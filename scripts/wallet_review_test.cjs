const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../apps/web/app.js'), 'utf8');
const boot = source.indexOf('try{const [c,s]=await');
const sender = '0x' + '1'.repeat(40);
function harness() {
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) elements.set(id, {
      value: id === 'amount' ? '1' : 'deposit', hidden: true,
      disabled: false, textContent: '', selectedOptions: [{text: 'Supply'}],
      addEventListener() {}
    });
    return elements.get(id);
  }
  const waiting = [];
  const context = vm.createContext({
    document: {getElementById: element, querySelector: () => element('label')},
    setTimeout, Date,
    provider: {request: async ({method}) => {
      if (method === 'eth_chainId') return '0x14a34';
      if (method === 'eth_call') return new Promise(resolve => waiting.push(resolve));
      throw Error('Unexpected RPC ' + method);
    }}
  });
  vm.runInContext(source.slice(0, boot), context);
  vm.runInContext("config={chainId:84532,vault:'0x" + '2'.repeat(40) +
    "',loan:'0x" + '3'.repeat(40) +
    "',loanDecimals:6,loanSymbol:'mUSD',collateralDecimals:18,collateralSymbol:'mETH'};" +
    "selectors=new Proxy({}, {get:()=> '12345678'}); account='" + sender +
    "'; wallet=provider;", context);
  return {context, element, waiting};
}
async function until(predicate) {
  for (let i=0;i<30 && !predicate();i++) await new Promise(r=>setImmediate(r));
  assert(predicate(), 'RPC request must reach the controlled delay');
}
async function quoteRace(change) {
  const h = harness();
  const operation = vm.runInContext('review()', h.context);
  await until(()=>h.waiting.length===1);
  if (change==='input') {
    h.element('amount').value='2';
    vm.runInContext('invalidate()',h.context);
  } else if (change==='account') {
    vm.runInContext("epoch++; account='0x" + '4'.repeat(40) + "'; invalidate()",h.context);
  }
  h.waiting.shift()('0x100000');
  await operation;
  assert.equal(h.element('confirm').hidden, change!=='none', 'Stale quote must not enable confirmation');
  assert.equal(vm.runInContext('pending === null',h.context),change!=='none');
}
async function overlappingQuotes() {
  const h=harness();
  const first=vm.runInContext('review()',h.context);
  await until(()=>h.waiting.length===1);
  h.element('amount').value='2';
  vm.runInContext('invalidate()',h.context);
  const second=vm.runInContext('review()',h.context);
  await until(()=>h.waiting.length===2);
  h.waiting[1]('0x200000');
  await second;
  h.waiting[0]('0x100000');
  await first;
  assert.equal(vm.runInContext('pending.args[0]',h.context),2000000n);
  assert.match(h.element('quote').textContent,/2 mUSD/);
}
async function refreshRace() {
  const h=harness();
  const operation=vm.runInContext('refresh()',h.context);
  await until(()=>h.waiting.length===8);
  vm.runInContext('epoch++; account=null; invalidate()',h.context);
  h.waiting.forEach(resolve=>resolve('0x1'));
  await operation;
  assert.equal(h.element('shares').textContent,'','Stale balances must not render');
}
(async()=>{
  for (const change of ['none','input','account']) {
    await quoteRace(change); console.log('PASS quote '+change);
  }
  await refreshRace(); console.log('PASS stale position response');
  await overlappingQuotes(); console.log('PASS latest quote wins out-of-order responses');
})().catch(error=>{console.error(error);process.exitCode=1;});
