const express=require('express'),crypto=require('crypto'),fs=require('fs'),path=require('path'),Database=require('better-sqlite3');
try{for(const l of fs.readFileSync('.env','utf8').split(/\r?\n/)){const m=l.match(/^\s*(\w+)\s*=\s*(.*?)\s*$/);if(m&&!(m[1] in process.env))process.env[m[1]]=m[2].replace(/^["']|["']$/g,'')}}catch{}
const {BOT_TOKEN,ADMIN_IDS='',WEBAPP_URL,PORT=3000}=process.env;
const admins=ADMIN_IDS.split(',').map(s=>s.trim()).filter(Boolean);
const STATUS=['new','confirmed','preparing','shipped','delivered','cancelled'];
const STATUS_UZ={new:'Yangi',confirmed:'Tasdiqlandi',preparing:'Tayyorlanmoqda',shipped:"Yo'lga chiqdi",delivered:'Yetkazildi',cancelled:'Bekor qilindi'};
const DATA=process.env.DATA_DIR||'.',UP=path.join(DATA,'uploads');fs.mkdirSync(UP,{recursive:true});
const db=new Database(path.join(DATA,'data.db'));db.pragma('journal_mode=WAL');
db.exec(`
create table if not exists products(id integer primary key autoincrement,name text not null,brand text default '',category text default '',type text default '',images text default '[]',price integer not null,discount_price integer,volume text default '',description text default '',stock integer default 0,published integer default 1);
create table if not exists orders(id integer primary key autoincrement,number text,tg_id text,name text,phone text,region text,city text,address text,comment text,payment text,total integer,status text default 'new',idem_key text,created_at text default (datetime('now')));
create unique index if not exists idem on orders(tg_id,idem_key);
create table if not exists order_items(id integer primary key autoincrement,order_id integer,product_id integer,name text,price integer,qty integer);`);

for(const q of ["alter table products add column variants text default '[]'","alter table order_items add column variant text default ''",'alter table orders add column delivery integer default 0','create table if not exists settings(k text primary key,v text)','create table if not exists users(tg_id text primary key,name text,phone text,region text,city text,address text,created_at text default (datetime(\'now\')))','create table if not exists promos(code text primary key,percent integer,active integer default 1)',"alter table orders add column promo text default ''",'alter table orders add column discount integer default 0',"alter table users add column birth text default ''","alter table users add column gender text default ''",'alter table users add column consent integer default 0','create table if not exists favs(tg_id text,product_id integer,primary key(tg_id,product_id))',"alter table users add column lang text default ''","alter table promos add column expires text default ''",'create table if not exists greeted(tg_id text,year integer,primary key(tg_id,year))',"alter table products add column notes_top text default ''","alter table products add column notes_mid text default ''","alter table products add column notes_base text default ''","alter table orders add column pay_status text default 'none'","alter table orders add column receipt text default ''"])try{db.exec(q)}catch{}
let BOTNAME='';const LOW=+process.env.LOW_STOCK||3;
const ST={uz:STATUS_UZ,ru:{new:'Новый',confirmed:'Подтверждён',preparing:'Готовится',shipped:'В пути',delivered:'Доставлен',cancelled:'Отменён'},en:{new:'New',confirmed:'Confirmed',preparing:'Preparing',shipped:'Shipped',delivered:'Delivered',cancelled:'Cancelled'}};
const BT={uz:{hi:"Assalomu alaykum! DORELIA SHOP'ga xush kelibsiz!\n\nO'zingizga yoqqan atirni tanlang va buyurtmangizni biz orqali qulay rasmiylashtiring.",btn:"🛍 Do'konni ochish",menu:"Do'kon",ok:'Rahmat! Raqamingiz saqlandi.',ord:'Buyurtma'},
 ru:{hi:"Здравствуйте! Добро пожаловать в DORELIA SHOP!\n\nВыберите понравившийся аромат и оформите заказ через нас.",btn:'🛍 Открыть магазин',menu:'Магазин',ok:'Спасибо! Ваш номер сохранён.',ord:'Заказ'},
 en:{hi:"Hello! Welcome to DORELIA SHOP!\n\nChoose the fragrance you love and place your order with us.",btn:'🛍 Open shop',menu:'Shop',ok:'Thank you! Your number has been saved.',ord:'Order'}};
const bl=m=>{const r=db.prepare('select lang from users where tg_id=?').get(String(m.from.id))?.lang,c=r||m.from?.language_code||'';return c.startsWith('ru')?'ru':c.startsWith('en')?'en':'uz'};
const WM={uz:"🌟 Xush kelibsiz, {n}!\n\nDORELIA oilasiga qo'shilganingiz bilan tabriklaymiz. Sizni nafis hidlar olami kutmoqda.",ru:"🌟 Добро пожаловать, {n}!\n\nПоздравляем с присоединением к семье DORELIA. Вас ждёт мир изысканных ароматов.",en:"🌟 Welcome, {n}!\n\nCongratulations on joining the DORELIA family. A world of exquisite fragrances awaits you."};
const OM={uz:"✨ Buyurtmangiz qabul qilindi!\n\nRahmat, {n}! {o} raqamli buyurtmangiz biz uchun juda qadrli. Atirlaringizni sizga yetkazish uchun hozirdanoq tayyorlay boshlaymiz.\n\nHar bir hid — o'zingiz haqingizda bir hikoya.\nDORELIA SHOP",ru:"✨ Ваш заказ принят!\n\nСпасибо, {n}! Заказ {o} очень важен для нас. Мы уже начинаем готовить ваши ароматы к отправке.\n\nКаждый аромат — это история о вас.\nDORELIA SHOP",en:"✨ Your order has been received!\n\nThank you, {n}! Order {o} means a lot to us. We are already preparing your fragrances.\n\nEvery scent tells a story about you.\nDORELIA SHOP"};
const SM={uz:{confirmed:"✅ {o} buyurtmangiz tasdiqlandi! Tanlovingiz bizni juda xursand qildi.",preparing:"🎁 {o} buyurtmangiz nafis tarzda qadoqlanmoqda. Har bir flakon sizga mehr bilan tayyorlanadi.",shipped:"🚚 {o} buyurtmangiz yo'lga chiqdi! Tez orada eshigingiz oldida bo'ladi.",delivered:"💛 {o} buyurtmangiz yetib keldi!\n\nYangi hidingiz sizga quvonch va ishonch olib kelsin. Bizni tanlaganingiz uchun rahmat. DORELIA SHOP sizni yana kutadi.",cancelled:"{o} buyurtmangiz bekor qilindi. Savollaringiz bo'lsa, bemalol yozing, doim yordamga tayyormiz."},
 ru:{confirmed:"✅ Ваш заказ {o} подтверждён! Ваш выбор нас очень порадовал.",preparing:"🎁 Заказ {o} изящно упаковывается. Каждый флакон готовится с любовью.",shipped:"🚚 Заказ {o} уже в пути! Скоро он будет у вашей двери.",delivered:"💛 Ваш заказ {o} доставлен!\n\nПусть новый аромат принесёт вам радость и уверенность. Спасибо, что выбрали нас. DORELIA SHOP будет рад видеть вас снова.",cancelled:"Заказ {o} отменён. Если есть вопросы, смело пишите — мы всегда на связи."},
 en:{confirmed:"✅ Your order {o} is confirmed! Your choice made us very happy.",preparing:"🎁 Order {o} is being beautifully wrapped. Every bottle is prepared with care.",shipped:"🚚 Order {o} is on its way! It will be at your door soon.",delivered:"💛 Your order {o} has arrived!\n\nMay your new fragrance bring you joy and confidence. Thank you for choosing us. DORELIA SHOP will be happy to see you again.",cancelled:"Order {o} has been cancelled. If you have any questions, just write to us — we are always here to help."}};
const ulang=(id,code)=>{const r=db.prepare('select lang from users where tg_id=?').get(String(id))?.lang,c=r||code||'';return c.startsWith('ru')?'ru':c.startsWith('en')?'en':'uz'};
const tg=(m,b)=>fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${m}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}).then(r=>r.json()).catch(e=>({ok:false,error:String(e)}));
const sum=n=>Number(n).toLocaleString('ru-RU')+" so'm";

// Telegram initData imzosini serverda tekshirish
function auth(req){
  const p=new URLSearchParams(req.get('x-init-data')||'');const hash=p.get('hash');p.delete('hash');
  if(!BOT_TOKEN||!hash)return null;
  const data=[...p.entries()].sort(([a],[b])=>a<b?-1:1).map(([k,v])=>`${k}=${v}`).join('\n');
  const key=crypto.createHmac('sha256','WebAppData').update(BOT_TOKEN).digest();
  const h=crypto.createHmac('sha256',key).update(data).digest('hex');
  if(h.length!==hash.length||!crypto.timingSafeEqual(Buffer.from(h),Buffer.from(hash)))return null;
  if(Date.now()/1000-Number(p.get('auth_date'))>86400)return null;
  try{return JSON.parse(p.get('user'))}catch{return null}
}
const needUser=(req,res,next)=>{const u=auth(req);if(!u)return res.status(401).json({error:"Telegram orqali oching"});req.user=u;next()};
const needAdmin=(req,res,next)=>needUser(req,res,()=>admins.includes(String(req.user.id))?next():res.status(403).json({error:'Ruxsat yo\'q'}));

const app=express();app.use(express.json({limit:'12mb'}));
app.use(express.static('public'));app.use('/uploads',express.static(UP));
const parse=r=>({...r,images:JSON.parse(r.images||'[]'),variants:JSON.parse(r.variants||'[]')});
function adjust(pid,v,d){
  const p=db.prepare('select * from products where id=?').get(pid);if(!p)return true;
  const vs=JSON.parse(p.variants||'[]');
  if(vs.length&&v){const x=vs.find(a=>a.label===v);if(!x)return d>0;if(x.stock+d<0)return false;x.stock+=d;db.prepare('update products set variants=?,stock=? where id=?').run(JSON.stringify(vs),vs.reduce((a,b)=>a+b.stock,0),pid);return true}
  if(p.stock+d<0)return false;db.prepare('update products set stock=stock+? where id=?').run(d,pid);return true}

const getBanner=()=>{try{return JSON.parse(db.prepare("select v from settings where k='banner'").get()?.v||'{}')}catch{return {}}};
const DL0={mode:'none',tashkent:0,regions:0,free_from:0};
const getDl=()=>{try{return {...DL0,...JSON.parse(db.prepare("select v from settings where k='delivery'").get()?.v||'{}')}}catch{return DL0}};
const calcDl=(region,sub)=>{const d=getDl();if(d.mode!=='auto')return 0;if(d.free_from>0&&sub>=d.free_from)return 0;return region==='Toshkent shahri'?d.tashkent:d.regions};
app.get('/api/products',(q,r)=>r.json(db.prepare('select * from products where published=1 order by id desc').all().map(parse)));
app.get('/api/me',(req,res)=>{const u=auth(req);res.json({user:!!u,admin:!!u&&admins.includes(String(u.id))})});

app.post('/api/orders',needUser,(req,res)=>{
  const ru=db.prepare('select consent,phone from users where tg_id=?').get(String(req.user.id));
  if(!ru?.consent||!ru.phone)return res.status(403).json({error:"Avval ro'yxatdan o'ting"});
  const b=req.body||{},c=s=>String(s||'').trim();
  const f={name:c(b.name).slice(0,80),phone:c(b.phone),region:c(b.region).slice(0,80),city:c(b.city).slice(0,80),address:c(b.address).slice(0,300),comment:c(b.comment).slice(0,300)};
  if(!f.name||!/^\+?[0-9 ()-]{9,17}$/.test(f.phone)||!f.region||!f.city||!f.address)return res.status(400).json({error:"Ma'lumotlarni to'g'ri to'ldiring"});
  const pm=b.payment==='card'?'card':'cod';
  if(!['cod','card'].includes(b.payment))return res.status(400).json({error:"To'lov usuli noto'g'ri"});
  if(pm==='card'&&!getCard().number)return res.status(400).json({error:"Karta orqali to'lov hozircha mavjud emas"});
  const key=c(b.key).slice(0,64);if(!key)return res.status(400).json({error:'Xatolik'});
  const dup=db.prepare('select number from orders where tg_id=? and idem_key=?').get(String(req.user.id),key);
  if(dup)return res.json({number:dup.number});
  const items=Array.isArray(b.items)?b.items.slice(0,30):[];if(!items.length)return res.status(400).json({error:"Savat bo'sh"});
  let order,lines=[];
  try{
    order=db.transaction(()=>{
      let total=0;
      for(const it of items){
        const q=parseInt(it.qty),p=db.prepare('select * from products where id=? and published=1').get(it.id);
        if(!p||!(q>0)||q>99)throw new Error('Mahsulot topilmadi');
        const vs=JSON.parse(p.variants||'[]');let price=p.discount_price||p.price,label='';
        if(vs.length){const x=vs.find(a=>a.label===it.v);if(!x)throw new Error('Hajmni tanlang');price=x.price;label=x.label}
        if(!adjust(p.id,label,-q))throw new Error(`"${p.name}${label?' '+label:''}" omborda yetarli emas`);
        total+=price*q;lines.push({p,q,price,label});
      }
      const pc=c(b.promo)?db.prepare("select * from promos where code=? and active=1 and (expires is null or expires='' or expires>=date('now'))").get(c(b.promo).toUpperCase()):null;
      if(c(b.promo)&&!pc)throw new Error('Promokod topilmadi');
      const disc=pc?Math.round(total*pc.percent/100):0,dv=calcDl(f.region,total),id=db.prepare('insert into orders(tg_id,name,phone,region,city,address,comment,payment,total,delivery,promo,discount,idem_key) values(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(String(req.user.id),f.name,f.phone,f.region,f.city,f.address,f.comment,pm,total-disc+dv,dv,pc?pc.code:'',disc,key).lastInsertRowid;
      const number='DR-'+(1000+id);db.prepare('update orders set number=? where id=?').run(number,id);if(pm==='card')db.prepare("update orders set pay_status='awaiting' where id=?").run(id);
      for(const l of lines)db.prepare('insert into order_items(order_id,product_id,name,price,qty,variant) values(?,?,?,?,?,?)').run(id,l.p.id,l.p.name+(l.label?' ('+l.label+')':''),l.price,l.q,l.label);
      return {number,total:total-disc+dv,dv,disc,promo:pc?pc.code:''};
    })();
  }catch(e){return res.status(400).json({error:e.message})}
  db.prepare('insert into users(tg_id,name,phone,region,city,address) values(?,?,?,?,?,?) on conflict(tg_id) do update set name=excluded.name,phone=excluded.phone,region=excluded.region,city=excluded.city,address=excluded.address').run(String(req.user.id),f.name,f.phone,f.region,f.city,f.address);
  const text=`🛍 Yangi buyurtma ${order.number}\n\n👤 ${f.name}\n📞 ${f.phone}\n\n`+lines.map(l=>`• ${l.p.name}${l.label?' '+l.label:''} × ${l.q} = ${sum(l.price*l.q)}`).join('\n')+`\n\n${order.disc?`🎟 Promokod ${order.promo}: −${sum(order.disc)}\n`:''}🚚 Yetkazish: ${order.dv>0?sum(order.dv):(getDl().mode==='auto'?'bepul':'alohida kelishiladi')}\n💰 Jami: ${sum(order.total)}\n📍 ${f.region}, ${f.city}, ${f.address}\n${pm==='card'?'💳 Karta orqali (chek kutilmoqda)':'💵 Naqd pul (yetkazilganda)'}`+(f.comment?`\n💬 ${f.comment}`:'');
  admins.forEach(a=>tg('sendMessage',{chat_id:a,text}));
  for(const l of lines){const p=db.prepare('select * from products where id=?').get(l.p.id),vs=JSON.parse(p.variants||'[]'),x=l.label?vs.find(a=>a.label===l.label):null,st=x?x.stock:p.stock;
    if(st<=LOW)admins.forEach(a=>tg('sendMessage',{chat_id:a,text:`⚠️ Omborda kam qoldi: ${p.name}${l.label?' '+l.label:''}: ${st} dona`}))}
  tg('sendMessage',{chat_id:req.user.id,text:(pm==='card'?OMC:OM)[ulang(req.user.id,req.user.language_code)].replace('{n}',f.name.split(' ')[0]).replace('{o}',order.number)});
  res.json({number:order.number,payment:pm,total:order.total});
});

app.get('/api/config',(q,r)=>r.json({operator:String(process.env.OPERATOR||'').replace(/^@/,''),delivery:getDl(),bot:BOTNAME,banner:getBanner(),theme:getTheme(),card:!!getCard().number,phone:String(process.env.PHONE||'').trim()}));
app.get('/api/my/orders',needUser,(req,res)=>{
  const o=db.prepare('select id,number,total,status,created_at,payment,pay_status from orders where tg_id=? order by id desc limit 30').all(String(req.user.id));
  o.forEach(x=>{x.items=db.prepare('select product_id,variant,name,qty from order_items where order_id=?').all(x.id);delete x.id});res.json(o);
});
app.post('/api/admin/delivery',needAdmin,(req,res)=>{const b=req.body||{},n=x=>Math.max(0,Math.round(+x)||0);
  const d={mode:b.mode==='auto'?'auto':'none',tashkent:n(b.tashkent),regions:n(b.regions),free_from:n(b.free_from)};
  db.prepare("insert into settings(k,v) values('delivery',?) on conflict(k) do update set v=excluded.v").run(JSON.stringify(d));res.json(d)});
const UQ="select name,phone,region,city,address,birth,gender,consent,lang,created_at,(select count(*) from orders o where o.tg_id=users.tg_id and o.status!='cancelled') as cnt,(select coalesce(sum(total),0) from orders o where o.tg_id=users.tg_id and o.status!='cancelled') as spent from users where tg_id=?";
app.get('/api/profile',needUser,(req,res)=>res.json(db.prepare(UQ).get(String(req.user.id))||{}));
app.post('/api/profile',needUser,(req,res)=>{
  const b=req.body||{},c=(x,n=100)=>String(x||'').trim().slice(0,n),id=String(req.user.id);
  const name=c(b.name,80),phone=c(b.phone,20),birth=c(b.birth,10),gender=['f','m'].includes(b.gender)?b.gender:'';
  const old=db.prepare('select consent from users where tg_id=?').get(id);
  if(name.length<2||!/^\+?[0-9 ()-]{9,17}$/.test(phone))return res.status(400).json({error:"Ism va telefon raqamini to'g'ri kiriting"});
  if(birth&&!(/^\d{4}-\d{2}-\d{2}$/.test(birth)&&+birth.slice(0,4)>=1930&&+birth.slice(0,4)<=new Date().getFullYear()-8))return res.status(400).json({error:"Tug'ilgan sanani to'g'ri kiriting"});
  if(!b.consent&&!old?.consent)return res.status(400).json({error:"Ma'lumotlarni qayta ishlashga rozilik kerak"});
  db.prepare('insert into users(tg_id,name,phone,birth,gender,region,city,address,consent) values(?,?,?,?,?,?,?,?,1) on conflict(tg_id) do update set name=excluded.name,phone=excluded.phone,birth=excluded.birth,gender=excluded.gender,region=excluded.region,city=excluded.city,address=excluded.address,consent=1').run(id,name,phone,birth,gender,c(b.region,80),c(b.city,80),c(b.address,300));
  if(!old?.consent)tg('sendMessage',{chat_id:id,text:WM[ulang(id,req.user.language_code)].replace('{n}',name.split(' ')[0])});
  res.json(db.prepare(UQ).get(id))});
app.post('/api/lang',needUser,(req,res)=>{const l=['uz','ru','en'].includes(req.body?.lang)?req.body.lang:'uz';
  db.prepare('insert into users(tg_id,lang) values(?,?) on conflict(tg_id) do update set lang=excluded.lang').run(String(req.user.id),l);res.json({ok:true})});
app.get('/api/favs',needUser,(req,res)=>res.json(db.prepare('select product_id from favs where tg_id=?').all(String(req.user.id)).map(x=>x.product_id)));
app.post('/api/favs',needUser,(req,res)=>{const id=String(req.user.id),pid=+req.body?.id;if(!pid)return res.status(400).json({error:'Xato'});
  req.body.on?db.prepare('insert or ignore into favs values(?,?)').run(id,pid):db.prepare('delete from favs where tg_id=? and product_id=?').run(id,pid);res.json({ok:true})});
app.post('/api/admin/banner',needAdmin,(req,res)=>{const b=req.body||{},c=(x,n)=>String(x||'').trim().slice(0,n),o={};
  for(const l of ['uz','ru','en'])o[l]={t:c(b[l]?.t,60),x:c(b[l]?.x,140)};
  db.prepare("insert into settings(k,v) values('banner',?) on conflict(k) do update set v=excluded.v").run(JSON.stringify(o));res.json(o)});
app.get('/api/admin/stats',needAdmin,(q,res)=>{
  const k=w=>db.prepare(`select count(*) c,coalesce(sum(total),0) s from orders where status!='cancelled' and (payment!='card' or pay_status='paid') and ${w}`).get();
  res.json({today:k("date(created_at,'+5 hours')=date('now','+5 hours')"),week:k("created_at>=datetime('now','-7 days')"),month:k("created_at>=datetime('now','-30 days')"),
    top:db.prepare("select oi.name,sum(oi.qty) qty,sum(oi.qty*oi.price) rev from order_items oi join orders o on o.id=oi.order_id where o.status!='cancelled' and (o.payment!='card' or o.pay_status='paid') and o.created_at>=datetime('now','-30 days') group by oi.name order by qty desc limit 5").all(),
    status:db.prepare('select status,count(*) c from orders group by status').all(),
    users:db.prepare('select count(*) c from users where consent=1').get().c,newUsers:db.prepare("select count(*) c from users where consent=1 and created_at>=datetime('now','-7 days')").get().c})});
app.delete('/api/profile',needUser,(req,res)=>{const id=String(req.user.id);db.prepare('delete from users where tg_id=?').run(id);db.prepare('delete from favs where tg_id=?').run(id);res.json({ok:true})});
app.delete('/api/admin/orders/:id',needAdmin,(req,res)=>{
  const o=db.prepare('select * from orders where id=?').get(+req.params.id);if(!o)return res.status(404).json({error:'Topilmadi'});
  db.transaction(()=>{
    if(['new','confirmed','preparing'].includes(o.status))for(const i of db.prepare('select product_id,qty,variant from order_items where order_id=?').all(o.id))adjust(i.product_id,i.variant,i.qty);
    db.prepare('delete from order_items where order_id=?').run(o.id);db.prepare('delete from orders where id=?').run(o.id)})();
  res.json({ok:true})});
app.get('/api/card',needUser,(req,res)=>{const c=getCard();c.number?res.json(c):res.status(404).json({error:"Karta orqali to'lov hozircha mavjud emas"})});
app.post('/api/orders/:number/receipt',needUser,(req,res)=>{
  const o=db.prepare('select * from orders where number=? and tg_id=?').get(String(req.params.number),String(req.user.id));
  if(!o||o.payment!=='card'||o.status==='cancelled'||!['awaiting','rejected'].includes(o.pay_status))return res.status(400).json({error:"Bu buyurtma uchun chek yuborib bo'lmaydi"});
  const m=String(req.body?.image||'').match(/^data:image\/jpeg;base64,(.+)$/);if(!m)return res.status(400).json({error:"Rasm noto'g'ri"});
  const buf=Buffer.from(m[1],'base64');if(buf.length<500||buf.length>8e6)return res.status(400).json({error:"Rasm noto'g'ri"});
  const file=crypto.randomUUID()+'.jpg';fs.writeFileSync(path.join(RC,file),buf);
  db.prepare("update orders set receipt=?,pay_status='review' where id=?").run(file,o.id);
  const cap=`🧾 To'lov cheki\n${o.number}\n👤 ${o.name} · ${o.phone}\n💰 ${sum(o.total)}\n\nTo'lov hisobingizga tushganini tekshiring.`;
  const kb={inline_keyboard:[[{text:'✅ Tasdiqlash',callback_data:'pay:ok:'+o.id},{text:'❌ Rad etish',callback_data:'pay:no:'+o.id}]]};
  for(const a of admins)sendPhoto(a,buf,cap,kb);res.json({ok:true})});
app.get('/api/admin/orders/:id/receipt',needAdmin,(req,res)=>{const o=db.prepare('select receipt from orders where id=?').get(+req.params.id),f=o?.receipt?path.resolve(RC,path.basename(o.receipt)):'';f&&fs.existsSync(f)?res.sendFile(f):res.status(404).json({error:'Chek topilmadi'})});
app.post('/api/admin/orders/:id/pay',needAdmin,(req,res)=>{const r=decidePay(+req.params.id,!!req.body?.ok);r.ok?res.json({ok:true}):res.status(400).json({error:r.msg})});
app.post('/api/admin/theme',needAdmin,(req,res)=>{const d={ny:req.body?.ny?1:0};db.prepare("insert into settings(k,v) values('theme',?) on conflict(k) do update set v=excluded.v").run(JSON.stringify(d));res.json(d)});
app.get('/api/admin/card',needAdmin,(q,r)=>r.json(getCard()));
app.post('/api/admin/card',needAdmin,(req,res)=>{const b=req.body||{},num=String(b.number||'').replace(/\D/g,''),c=(x,n)=>String(x||'').trim().slice(0,n);
  if(num&&(num.length<12||num.length>19))return res.status(400).json({error:"Karta raqami 12-19 ta raqamdan iborat bo'lsin"});
  const d={number:num,holder:c(b.holder,60),note:c(b.note,100)};db.prepare("insert into settings(k,v) values('card',?) on conflict(k) do update set v=excluded.v").run(JSON.stringify(d));res.json(d)});
app.get('/api/admin/users',needAdmin,(q,r)=>r.json(db.prepare("select name,phone,region,city,birth,created_at,(select count(*) from orders o where o.tg_id=users.tg_id and o.status!='cancelled') cnt,(select coalesce(sum(total),0) from orders o where o.tg_id=users.tg_id and o.status!='cancelled') spent from users where phone is not null order by created_at desc limit 300").all()));
app.get('/api/admin/promos',needAdmin,(q,r)=>r.json(db.prepare('select code,percent,expires from promos where active=1 order by rowid desc').all()));
app.post('/api/admin/promos',needAdmin,(req,res)=>{const code=String(req.body?.code||'').trim().toUpperCase(),pc=Math.round(+req.body?.percent);
  if(!/^[A-Z0-9_-]{3,20}$/.test(code)||!(pc>=1&&pc<=90))return res.status(400).json({error:"Kod 3-20 ta harf/raqam, chegirma 1-90% bo'lsin"});
  db.prepare('insert into promos(code,percent,active) values(?,?,1) on conflict(code) do update set percent=excluded.percent,active=1').run(code,pc);res.json({ok:true})});
app.delete('/api/admin/promos/:code',needAdmin,(req,res)=>{db.prepare('delete from promos where code=?').run(String(req.params.code).toUpperCase());res.json({ok:true})});
app.post('/api/promo/check',needUser,(req,res)=>{const p=db.prepare("select code,percent from promos where code=? and active=1 and (expires is null or expires='' or expires>=date('now'))").get(String(req.body?.code||'').trim().toUpperCase());p?res.json(p):res.status(404).json({error:'Promokod topilmadi'})});
app.get('/api/admin/products',needAdmin,(q,r)=>r.json(db.prepare('select * from products order by id desc').all().map(parse)));
app.post('/api/admin/products',needAdmin,(req,res)=>{
  const b=req.body||{},name=String(b.name||'').trim(),vars=(Array.isArray(b.variants)?b.variants:[]).slice(0,8).map(x=>({label:String(x.label||'').trim().slice(0,20),price:Math.round(+x.price),stock:Math.max(0,parseInt(x.stock)||0)})).filter(x=>x.label&&x.price>0),price=vars.length?Math.min(...vars.map(x=>x.price)):Math.round(+b.price);
  if(!name||!(price>0))return res.status(400).json({error:'Nomi va narxini kiriting'});
  const images=(Array.isArray(b.images)?b.images:[]).slice(0,6).map(x=>{
    if(typeof x!=='string')return null;const m=x.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
    if(m){const f=crypto.randomUUID()+'.'+(m[1]==='jpeg'?'jpg':m[1]);fs.writeFileSync(path.join(UP,f),Buffer.from(m[2],'base64'));return '/uploads/'+f}
    return /^\/uploads\/[\w.-]+$/.test(x)?x:null}).filter(Boolean);
  let dp=Math.round(+b.discount_price)||null;if(dp&&dp>=price)dp=null;if(vars.length)dp=null;
  const v={name,brand:String(b.brand||'').trim(),category:String(b.category||''),type:String(b.type||''),images:JSON.stringify(images),price,dp,volume:String(b.volume||'').trim(),description:String(b.description||'').trim(),stock:vars.length?vars.reduce((a,x)=>a+x.stock,0):Math.max(0,parseInt(b.stock)||0),variants:JSON.stringify(vars),nt:String(b.notes_top||'').trim().slice(0,200),nm:String(b.notes_mid||'').trim().slice(0,200),nb:String(b.notes_base||'').trim().slice(0,200),pub:b.published?1:0};
  if(b.id){db.prepare('update products set name=@name,brand=@brand,category=@category,type=@type,images=@images,price=@price,discount_price=@dp,volume=@volume,description=@description,stock=@stock,variants=@variants,notes_top=@nt,notes_mid=@nm,notes_base=@nb,published=@pub where id=@id').run({...v,id:+b.id})}
  else db.prepare('insert into products(name,brand,category,type,images,price,discount_price,volume,description,stock,variants,notes_top,notes_mid,notes_base,published) values(@name,@brand,@category,@type,@images,@price,@dp,@volume,@description,@stock,@variants,@nt,@nm,@nb,@pub)').run(v);
  res.json({ok:true});
});
app.delete('/api/admin/products/:id',needAdmin,(req,res)=>{db.prepare('delete from products where id=?').run(+req.params.id);res.json({ok:true})});
app.get('/api/admin/orders',needAdmin,(q,res)=>{
  const o=db.prepare('select * from orders order by id desc limit 100').all();
  o.forEach(x=>x.items=db.prepare('select name,price,qty from order_items where order_id=?').all(x.id));res.json(o);
});
app.post('/api/admin/orders/:id/status',needAdmin,(req,res)=>{
  const s=req.body?.status;if(!STATUS.includes(s))return res.status(400).json({error:'Status xato'});
  const o=db.prepare('select * from orders where id=?').get(+req.params.id);if(!o)return res.status(404).json({error:'Topilmadi'});
  if(o.status===s)return res.json({ok:true});
  try{db.transaction(()=>{
    const its=db.prepare('select product_id,qty,variant from order_items where order_id=?').all(o.id);
    if(s==='cancelled')for(const i of its)adjust(i.product_id,i.variant,i.qty);
    else if(o.status==='cancelled')for(const i of its)if(!adjust(i.product_id,i.variant,-i.qty))throw new Error("Omborda yetarli emas, buyurtmani tiklab bo'lmaydi");
    db.prepare('update orders set status=? where id=?').run(s,o.id);
  })()}catch(e){return res.status(400).json({error:e.message})}
  {const l=db.prepare('select lang from users where tg_id=?').get(o.tg_id)?.lang||'uz',t=((SM[l]||SM.uz)[s]||`${(BT[l]||BT.uz).ord} {o}: ${(ST[l]||ST.uz)[s]}`).replace('{o}',o.number);tg('sendMessage',{chat_id:o.tg_id,text:t})}res.json({ok:true});
});

const RC=path.join(DATA,'receipts');fs.mkdirSync(RC,{recursive:true});
const getTheme=()=>{try{return {ny:1,...JSON.parse(db.prepare("select v from settings where k='theme'").get()?.v||'{}')}}catch{return {ny:1}}};
const getCard=()=>{try{return {number:'',holder:'',note:'',...JSON.parse(db.prepare("select v from settings where k='card'").get()?.v||'{}')}}catch{return {number:'',holder:'',note:''}}};
const OMC={uz:"✨ Buyurtmangiz qabul qilindi!\n\nRahmat, {n}! {o} raqamli buyurtma uchun to'lovni amalga oshirib, to'lov chekini Mini App orqali yuboring (Profil → Buyurtmalar). Chek tasdiqlangach buyurtmangiz tayyorlanadi.\nDORELIA SHOP",ru:"✨ Ваш заказ принят!\n\nСпасибо, {n}! Оплатите заказ {o} и отправьте чек через Mini App (Профиль → Заказы). После подтверждения чека мы начнём готовить заказ.\nDORELIA SHOP",en:"✨ Your order has been received!\n\nThank you, {n}! Please pay for order {o} and send the receipt via the Mini App (Profile → Orders). We will start preparing it once the receipt is confirmed.\nDORELIA SHOP"};
const PAY_OK={uz:"💳 {o} buyurtmangiz uchun to'lov tasdiqlandi! Rahmat, buyurtmangiz tayyorlanmoqda.",ru:"💳 Оплата заказа {o} подтверждена! Спасибо, заказ готовится.",en:"💳 Payment for order {o} is confirmed! Thank you, your order is being prepared."};
const PAY_NO={uz:"❗️ {o} buyurtmangiz uchun to'lov cheki tasdiqlanmadi: to'lov hisobimizga tushmagan. Agar to'lov qilgan bo'lsangiz, Mini App → Profil → Buyurtmalar orqali chekni qayta yuboring yoki operator bilan bog'laning.",ru:"❗️ Чек по заказу {o} не подтверждён: оплата на наш счёт не поступила. Если вы оплатили, отправьте чек повторно через Mini App (Профиль → Заказы) или свяжитесь с оператором.",en:"❗️ The receipt for order {o} was not confirmed: the payment has not reached our account. If you have paid, please resend the receipt via the Mini App (Profile → Orders) or contact the operator."};
async function sendPhoto(chat,buf,caption,kb){try{const fd=new FormData();fd.append('chat_id',String(chat));fd.append('caption',caption);fd.append('photo',new Blob([buf],{type:'image/jpeg'}),'receipt.jpg');if(kb)fd.append('reply_markup',JSON.stringify(kb));return await (await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`,{method:'POST',body:fd})).json()}catch(e){return {ok:false}}}
function decidePay(id,ok){const o=db.prepare('select * from orders where id=?').get(id);
  if(!o||o.payment!=='card')return {ok:false,msg:'Buyurtma topilmadi'};
  if(o.pay_status!=='review')return {ok:false,msg:"Bu chek allaqachon ko'rib chiqilgan"};
  if(ok)db.prepare("update orders set pay_status='paid',status=case when status='new' then 'confirmed' else status end where id=?").run(id);else db.prepare("update orders set pay_status='rejected' where id=?").run(id);
  tg('sendMessage',{chat_id:o.tg_id,text:(ok?PAY_OK:PAY_NO)[ulang(o.tg_id)].replace('{o}',o.number)});
  const label=ok?'✅ Tasdiqlandi':'❌ Rad etildi';return {ok:true,msg:label,label}}
const BD={uz:"🎂 Tug'ilgan kuningiz bilan, {n}!\n\nDORELIA SHOP sizga maxsus sovg'a tayyorladi: {p}% chegirma.\nPromokod: {c}\nBuyurtma berishda kiriting, 7 kun amal qiladi. Yoqimli xaridlar!",ru:"🎂 С днём рождения, {n}!\n\nDORELIA SHOP приготовил для вас подарок: скидка {p}%.\nПромокод: {c}\nВведите его при оформлении заказа, действует 7 дней. Приятных покупок!",en:"🎂 Happy birthday, {n}!\n\nDORELIA SHOP has a gift for you: {p}% off.\nPromo code: {c}\nEnter it at checkout, valid for 7 days. Happy shopping!"};
const tashNow=()=>new Date(Date.now()+5*3600e3);
function birthdays(){const n=tashNow(),md=String(n.getUTCMonth()+1).padStart(2,'0')+'-'+String(n.getUTCDate()).padStart(2,'0'),yr=n.getUTCFullYear(),pc=+process.env.BDAY_PERCENT||10;
  const us=db.prepare("select tg_id,name,lang from users where consent=1 and substr(birth,6,5)=? and tg_id not in (select tg_id from greeted where year=?)").all(md,yr);
  for(const u of us){const code='HB'+crypto.randomBytes(3).toString('hex').toUpperCase(),exp=new Date(Date.now()+7*864e5).toISOString().slice(0,10);
    db.prepare('insert into promos(code,percent,active,expires) values(?,?,1,?)').run(code,pc,exp);db.prepare('insert into greeted values(?,?)').run(u.tg_id,yr);
    tg('sendMessage',{chat_id:u.tg_id,text:BD[['ru','en'].includes(u.lang)?u.lang:'uz'].replace('{n}',(u.name||'').split(' ')[0]).replace('{c}',code).replace('{p}',pc)})}}
setInterval(()=>{if(tashNow().getUTCHours()===10)birthdays()},30*60e3);
if(tashNow().getUTCHours()>=10)birthdays();
app.listen(PORT,()=>console.log('DORELIA SHOP: http://localhost:'+PORT));

// Bot: faqat /start va Mini App tugmasi
async function bot(){
  if(!BOT_TOKEN||!WEBAPP_URL)return console.warn('BOT_TOKEN va WEBAPP_URL kiritilmagan, bot ishga tushmadi');
  await tg('deleteWebhook',{});
  await tg('setChatMenuButton',{menu_button:{type:'web_app',text:"Do'kon",web_app:{url:WEBAPP_URL}}});
  BOTNAME=(await tg('getMe',{})).result?.username||'';
  let off=0;
  for(;;){
    const r=await tg('getUpdates',{offset:off,timeout:30});
    if(!r.ok){await new Promise(s=>setTimeout(s,5000));continue}
    for(const u of r.result){off=u.update_id+1;const m=u.message;
      if(u.callback_query){const q=u.callback_query,d=String(q.data||'').split(':');
        if(d[0]==='pay'&&admins.includes(String(q.from.id))){const r2=decidePay(+d[2],d[1]==='ok');tg('answerCallbackQuery',{callback_query_id:q.id,text:r2.msg});
          if(r2.ok&&q.message)tg('editMessageReplyMarkup',{chat_id:q.message.chat.id,message_id:q.message.message_id,reply_markup:{inline_keyboard:[[{text:r2.label,callback_data:'noop'}]]}})}
        else tg('answerCallbackQuery',{callback_query_id:q.id});continue}
      if(m?.contact&&m.contact.user_id===m.from?.id){const ph=(m.contact.phone_number.startsWith('+')?'':'+')+m.contact.phone_number;
        db.prepare('insert into users(tg_id,name,phone) values(?,?,?) on conflict(tg_id) do update set phone=excluded.phone').run(String(m.from.id),[m.from.first_name,m.from.last_name].filter(Boolean).join(' '),ph);
        tg('sendMessage',{chat_id:m.chat.id,text:BT[bl(m)].ok,reply_markup:{remove_keyboard:true}})}
      if(m?.text?.startsWith('/start')){const B=BT[bl(m)],url=WEBAPP_URL+(/^\/start p\d+/.test(m.text)?'?p='+m.text.match(/p(\d+)/)[1]:'');
        tg('sendMessage',{chat_id:m.chat.id,text:B.hi,reply_markup:{inline_keyboard:[[{text:B.btn,web_app:{url}}]]}});
        tg('setChatMenuButton',{chat_id:m.chat.id,menu_button:{type:'web_app',text:B.menu,web_app:{url:WEBAPP_URL}}})}}
  }
}
bot();
