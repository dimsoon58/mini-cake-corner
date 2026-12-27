// F52 — « Coffre Revolut » : migration rejouable, reçu par, coffre, historique, accès.
//   cd supabase/tests/refunds && node test_f52_payment_custody.mjs
import {PGlite} from '@electric-sql/pglite'; import fs from 'fs';
const db=new PGlite(); let f=0; const ok=(n,c,x)=>{console.log(c?'PASS':'FAIL',n,c?'':JSON.stringify(x));if(!c)f++};
await db.exec(`create role anon;create role authenticated;create role service_role;
create type ps as enum('paid','pending','refunded','cancelled','failed');
create table orders(id uuid primary key,order_number text,first_name text,last_name text,phone text,customer_instagram text,pickup_delivery_date date,is_test bool default false,created_via text,paid_at timestamptz,paid_amount numeric,payment_method text,payment_note text,payment_status ps);
create table manual_order_payments(id uuid primary key,order_id uuid,amount numeric,method text,paid_at timestamptz,note text,status text);
create table order_edits(id uuid primary key,order_id uuid,supplement_amount numeric,supplement_method text,supplement_paid_at timestamptz,supplement_note text,supplement_status text);
create table gift_cards(id uuid primary key,buyer_name text,initial_amount numeric,payment_method text,paid_at timestamptz,created_at timestamptz default now(),note text,source text,offered bool);
create table compta_audit(id bigserial primary key,table_name text not null,row_id text not null,action text not null,before jsonb,after jsonb,actor text,created_at timestamptz default now());`);
const u=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
await db.exec(`insert into orders values
('${u(1)}','A','Ann','', '',null,'2026-10-01',false,'admin','2026-10-01',50,'twint','twint mel','paid'),
('${u(2)}','B','','','','@b','2026-10-02',false,'admin','2026-10-01',63,'twint','twint mel','paid'),
('${u(3)}','C','C','','',null,'2026-10-03',false,'admin','2026-10-01',288,'twint',null,'paid'),
('${u(4)}','T','T','','',null,'2026-10-03',true,'admin','2026-10-01',10,'twint',null,'paid'),
('${u(5)}','W','W','','',null,'2026-10-03',false,'site','2026-10-01',70,'postfinance',null,'paid'),
('${u(6)}','Z','Z','','',null,'2026-10-03',false,'admin','2026-10-01',0,null,null,'paid'),
('${u(7)}','L','L','','',null,'2026-10-04',false,'admin','2026-10-01',80,'twint','virement eli','paid');
insert into manual_order_payments values('${u(11)}','${u(1)}',50,'twint','2026-10-01','twint mel','recorded'),('${u(12)}','${u(1)}',50,'twint','2026-10-01','x','cancelled'),
('${u(13)}','${u(3)}',258,'twint','2026-10-01',null,'recorded'),('${u(14)}','${u(5)}',70,'postfinance','2026-10-01',null,'recorded');
insert into order_edits values('${u(21)}','${u(3)}',30,'twint','2026-10-02',null,'paid'),('${u(22)}','${u(7)}',20,'cash','2026-10-02','reçu par Mel - eli','paid'),('${u(23)}','${u(5)}',9,'postfinance','2026-10-02',null,'paid');
insert into gift_cards values('${u(31)}','G',40,'cash',null,now(),null,'manual',false),('${u(32)}','G',40,null,null,now(),null,'manual',true),('${u(33)}','G',130,null,now(),now(),null,'online',false);`);
const mig=fs.readFileSync(new URL('../../migrations/20261227123743_f52_payment_custody.sql', import.meta.url),'utf8');
const mig2=fs.readFileSync(new URL('../../migrations/20261227124353_f52_custody_postfinance.sql', import.meta.url),'utf8');
await db.exec(mig); await db.exec(mig); await db.exec(mig2); await db.exec(mig2); ok('migration rejouable',true);
const ov=async()=>(await db.query('select payment_custody_overview() x')).rows[0].x;
let o=await ov(); const g=(s,n)=>o.find(r=>r.source===s&&r.id===u(n));
ok('7 lignes',o.length===7,o); ok('nom instagram',g('order',2).customer==='@b'); ok('ancienne moins supplément',+g('order',7).amount===60,g('order',7));
ok('mel deviné',g('payment',11).receivedBy==='mel'&&g('payment',11).guessed); ok('eli deviné',g('order',7).receivedBy==='eli'); ok('reçu par Mel prioritaire',g('edit',22).receivedBy==='mel'); ok('inconnu',g('payment',13).receivedBy===null);
const set=(s,n,w,v,d=null)=>db.query('select payment_custody_set($1,$2,$3,$4,$5,$6)',[s,u(n),w,v,d,'mel@x']);
await set('payment',13,'receiver','eli'); await set('payment',13,'revolut','yes','2026-10-05'); await set('payment',13,'note',' ok ');
o=await ov(); let r=g('payment',13); ok('choix gardé',r.receivedBy==='eli'&&r.onRevolut&&r.revolutOn==='2026-10-05'&&r.note==='ok'&&!r.guessed,r);
await set('payment',13,'revolut','no'); o=await ov(); r=g('payment',13); ok('annulable',!r.onRevolut&&r.revolutOn===null&&r.receivedBy==='eli');
await set('order',7,'receiver','revolut'); o=await ov(); ok('direct Revolut = fait',g('order',7).onRevolut);
const bad=async(n,p)=>{try{await p();ok(n,false)}catch(e){ok(n,true)}};
await bad('futur refusé',()=>set('payment',13,'revolut','yes','2999-01-01')); await bad('postfinance refusé',()=>set('payment',14,'revolut','yes','2026-10-01')); await bad('receveur inconnu refusé',()=>set('payment',13,'receiver','bob'));
ok('historique',(await db.query('select count(*)::int n from compta_audit')).rows[0].n===5);
ok('anon sans accès',!(await db.query("select has_function_privilege('anon','payment_custody_overview()','execute') x")).rows[0].x && !(await db.query("select has_table_privilege('authenticated','payment_custody','select') x")).rows[0].x);
ok('commandes intactes',+(await db.query('select sum(paid_amount) s from orders')).rows[0].s===561);
await set('payment',13,'revolut','yes','2026-10-05'); await set('payment',13,'receiver','postfinance'); o=await ov(); r=g('payment',13);
ok('PostFinance Bento : reçu, pas au coffre',r.receivedBy==='postfinance'&&!r.onRevolut&&r.revolutOn===null,r);
await bad('PostFinance Bento : cocher refusé',()=>set('payment',13,'revolut','yes','2026-10-05'));
const note=async t=>(await db.query('select _custody_receiver_from_note($1) x',[t])).rows[0].x;
ok('notes relues',await note('reçu sur PostFinance Bento - mel')==='postfinance'&&await note('reçu directement sur Revolut')==='revolut'&&await note('postfinance')===null);
ok('accès inchangé',!(await db.query("select has_function_privilege('anon','payment_custody_set(text,uuid,text,text,date,text)','execute') x")).rows[0].x);
console.log('échecs',f); process.exit(f ? 1 : 0);
