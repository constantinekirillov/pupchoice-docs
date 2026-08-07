const { Renderer } = require('./lib/render');
const cards = require('./lib/cards');
const trans = require('./lib/transition');
const copy = require('./content/copy');
const W=1080,H=1920;
(async()=>{
  const R=new Renderer(W,H,'.work/preview'); await R.open();
  const out={};
  out.slogan=await R.shot(cards.sloganCard(W,H,copy),'p-slogan');
  out.product=await R.shot(cards.productCard(W,H,copy.PRODUCTS[2]),'p-product');
  out.stats=await R.shot(cards.statsCard(W,H,copy.BEATS[0]),'p-stats');
  out.statement=await R.shot(cards.statementCard(W,H,copy.BEATS[3]),'p-statement');
  out.booth=await R.shot(cards.boothCard(W,H,copy),'p-booth');
  out.slate=await R.shot(cards.slateCard(W,H,{slot:'hip-joint<br>clip 1',product:'ADVANCED HIP & JOINT — Beef Soft Chews',overlay:'Ten joint actives. One treat.',seconds:7}),'p-slate');
  out.wipe=await R.shot(trans.frameHtml(W,H,0.34),'p-wipe',true);
  await R.close();
  console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error(e);process.exit(1)});
