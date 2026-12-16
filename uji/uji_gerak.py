r"""UJI GERAK: simulasi dipercepat untuk memeriksa tabrakan, orang macet, dan orang menembus perabot.
Butuh: `python uji/uji.py --lihat` sedang jalan di jendela lain, `pip install playwright`, dan Google Chrome.
  python uji/uji_gerak.py [menit] [jumlah tim, pisahkan koma]     bawaan: 6 menit, 0,2,4,6 tim
  jumlah tim + 100 = tiap tim 6 anggota; + 200 = para Head sedang rapat"""
import json
import sys
from playwright.sync_api import sync_playwright as P

menit = float(sys.argv[1]) if len(sys.argv) > 1 else 6
daftar = [int(x) for x in (sys.argv[2] if len(sys.argv) > 2 else '0,2,4,6').split(',')]


def data(n,per=3):
    a=[dict(id='sesi-ceo',sesi='ceo',peran='Lead',status='menunggu',deskripsi='Chat Master',master='aktif',idle=1,tugas=[])]
    for i in range(n%100):
        L=f'{i}aaaaaa0'; a.append(dict(id='sesi-'+L,sesi=L,peran='Lead',status='jalan' if i%2 else 'menunggu',deskripsi=f'Tim{i}',tugas_kini='Mengerjakan sesuatu yang panjang',tugas=[],idle=1))
        for k in range(1,(per if n%200<100 else 6)+1): a.append(dict(id=f'sesi-{i}aaaaaa{k}',sesi=f'{i}aaaaaa{k}',peran='Lead',status='menunggu' if k<3 else 'jalan',deskripsi=f'Tim{i} - F{k}',tugas_kini='x',tugas=[],idle=1,induk=L,teks_akhir='Selesai semua.'))
    for k in range(4): a.append(dict(id=f'sesi-solo{k}',sesi=f'solo{k}',peran='Lead',status='menunggu',deskripsi=f'Solo{k}',tugas_kini='Kerja sendiri saja hari ini',tugas=[],idle=1))
    if n>=200:   # 2xx = para Head sedang saling kirim pesan (rapat)
        for x in a:
            if x['deskripsi'] in ('Tim0','Solo0','Solo1'): x['tugas']=[{'teks':'[via '+{'Tim0':'Tim1','Solo0':'Tim0','Solo1':'Tim1'}[x['deskripsi']]+'] Tolong cek ini','mulai':1}]
    return json.dumps({'agen':a,'sekarang':1})


# jarakMin: jarak terdekat antar orang (m); masukPenghalang: berapa kali badan masuk perabot; macet: orang yang berhenti > 40 dtk di tengah urusan
JS="""(menit)=>{HIDUP.jeda=true;const O=HIDUP.ORANG,T=KARAKTER3D.TOKOH,dt=1/30,n=menit*60/dt;let pt=0,pj=0,dekat=9,dk='',tab=0,masuk=0,mk={},loncat=0,lk='',rc=0,rt=0,rmax=0,gagal=0,diam=new Map(),macet={},kunj={},lap=0,maksJ=0;
 const r0=HIDUP.rencana;const p=HIDUP.peta;const pos=new Map(),per=new Map();let t0=performance.now(),lamb=0;
 const kk=(o,x,z)=>{const dx=x-o.x,dz=z-o.z,a=Math.abs(o.c*dx-o.s*dz)-o.hw,b=Math.abs(o.s*dx+o.c*dz)-o.hd;return a>0&&b>0?Math.hypot(a,b):Math.max(a,b)};
 for(let i=0;i<n;i++){const q0=performance.now();HIDUP.langkah(dt);const q=performance.now()-q0;lamb=Math.max(lamb,q);if(q>12)(window.__l=window.__l||[]).push([+q.toFixed(0),HIDUP.simpulTerakhir]);if(q>30)rc++;
  if(i%900==0){const sesi=[...T.values()].filter(t=>t.jenis=='pegawai'&&t.agen);const t=sesi[(i/900*7)%sesi.length|0];HIDUP.lapor(t.agen)}
  if(i%450==0)KARAKTER3D.aturPegawai();
  const v=[...T.values()];let jl=0;for(const a of v){const A=a.wadah.position,o=O.get(a.id);if(!o)continue;if(o.jalur)jl++;const l=pos.get(a.id);if(l&&!o.muncul){const d=Math.hypot(A.x-l[0],A.z-l[1]);if(d>.12){loncat++;lk=a.id+' '+d.toFixed(2)+' '+o.jenis+' w'+HIDUP.jam().toFixed(1)}}pos.set(a.id,[A.x,A.z]);
   const sg=o.jalur&&o.jalur.find(q=>q.w>HIDUP.jam());if(o.jalur&&o.gerak&&sg&&sg.lompat===undefined&&Math.abs(A.y-.035)<1e-4){let m=9,mj='';for(const g of p().PENG){const d=kk(g,A.x,A.z);if(d<m){m=d;mj=g.jenis}}if(m<.17){masuk++;mk[mj]=Math.min(mk[mj]??9,+m.toFixed(3))}}
   const k=o.diCEO?'CEO':o.tempat&&!o.jalur&&!o.kursi===!o.tempat.kursi&&Math.hypot(o.x-o.tempat.x,o.z-o.tempat.z)<.2?o.tempat.id:null;if(k&&per.get(a.id)!==k){kunj[k]=(kunj[k]||0)+1}per.set(a.id,k);
   if(t_away(o)){diam.set(a.id,(diam.get(a.id)||0)+dt);if(diam.get(a.id)>40)macet[a.id+' '+o.jenis]=Math.round(diam.get(a.id))}else diam.delete(a.id)}
  maksJ=Math.max(maksJ,jl);const pn=v.filter(a=>{const p=a.wadah.position;return p.x>3&&p.x<8&&p.z<4&&a.jenis!='barista'}).length;pt=Math.max(pt,pn);pj+=pn;
  for(let x=0;x<v.length;x++)for(let y=x+1;y<v.length;y++){const A=v[x].wadah.position,B=v[y].wadah.position,d=Math.hypot(A.x-B.x,A.z-B.z),ox=O.get(v[x].id),oy=O.get(v[y].id);if(!(ox&&ox.gerak)&&!(oy&&oy.gerak))continue;if(d<dekat){dekat=d;dk=v[x].id+' ('+ox?.jenis+') & '+v[y].id+' ('+oy?.jenis+') di '+A.x.toFixed(1)+','+A.z.toFixed(1)}if(d<.4)tab++}}
 function t_away(o){return o.t.jenis=='pegawai'&&!o.jalur&&!o.diCEO&&/kembali|lapor|datang|pulang/.test(o.jenis)}
 return {orang:T.size,jarakMin:+dekat.toFixed(3),dk,bingkaiDekat40cm:tab,masukPenghalang:masuk,mk,loncat,lk,langkahTerlama_ms:+lamb.toFixed(1),bingkaiLebih30ms:rc,maksJalan:maksJ,pantriMaks:pt,pantriRata:+(pj/n).toFixed(1),lambat:(window.__l||[]).slice(0,30).join(' | '),macet,kunj,detik:((performance.now()-t0)/1000).toFixed(1)}}"""

gagal = False
with P() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] if sys.platform == 'win32' else [])
    for n in daftar:
        g = b.new_page(viewport={'width': 1600, 'height': 1000})
        galat = []
        g.on('pageerror', lambda x: galat.append(str(x)[:300]))
        g.route('**/api/sesi*', lambda r: r.fulfill(status=200, content_type='application/json', body=data(n)))
        g.goto('http://localhost:18820/')
        g.wait_for_function('window.HIDUP&&window.OVERHEAD&&KARAKTER3D.TOKOH.size>6', timeout=40000)
        g.wait_for_timeout(2500)
        h = g.evaluate(JS, menit)
        lulus = not galat and not h['masukPenghalang'] and not h['macet'] and h['jarakMin'] > 0.4
        gagal |= not lulus
        print('LULUS ' if lulus else 'GAGAL ', f"{n} tim: {h['orang']} orang, jarak terdekat {h['jarakMin']} m, tembus {h['masukPenghalang']}, macet {h['macet'] or 0}", galat or '')
        g.close()
    b.close()
sys.exit(1 if gagal else 0)
