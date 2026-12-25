# 学習した重みを、正規化をたたみ込んで半精度にし、src/21-weights.js に書く： python export.py m1.pt ../../src/21-weights.js
import torch,sys,base64,subprocess,os
from net import Net
c=torch.load(sys.argv[1]);n=Net(c['K']);n.load_state_dict(c['m']);n.eval();o=[]
def fold(w,bn):  # w: [out,in,k,k]
    g=bn.weight/torch.sqrt(bn.running_var+bn.eps);return w*g.view(-1,1,1,1),bn.bias-bn.running_mean*g
def ds(m):
    o.append(m.d.weight[:,0].permute(1,2,0).reshape(-1));w,b=fold(m.p.weight,m.n);o.append(w[:,:,0,0].t().reshape(-1));o.append(b)
w,b=fold(n.c0.weight,n.n0);o+= [w[:,0].permute(1,2,0).reshape(-1),b]
for m in [n.a1,n.b0,n.b1,n.b2,n.h0,*n.h]:ds(m)
o.append(n.u1.weight[:,:,0,0].t().reshape(-1))
for m in [n.v1,n.v1b]:ds(m)
o.append(n.u2.weight[:,:,0,0].t().reshape(-1))
for m in [n.v2,n.v3]:ds(m)
w=torch.zeros(56,40);w[:c['K']+4]=n.o.weight[:,:,0,0];b=torch.zeros(56);b[:c['K']+4]=n.o.bias;o+=[w.t().reshape(-1),b]
v=torch.cat(o).detach().half().contiguous();raw=bytes(v.view(torch.uint8).tolist())
here=os.path.dirname(os.path.abspath(__file__));wasm=subprocess.run(['node','-e',"import(process.argv[1]).then(m=>process.stdout.write(m.wasm.toString('base64')))",'file:///'+os.path.join(here,'../wasm.mjs').replace(os.sep,'/')],capture_output=True,text=True,check=True).stdout
open(sys.argv[2],'w',newline='\n').write('/* 学習した重み（半精度）と計算の部品。tools/train/export.py が作る。直接書き換えない */\nconst NET_WASM="%s";\nconst NET_WEIGHTS="%s";\n'%(wasm,base64.b64encode(raw).decode()));print(len(v),'weights',len(raw)*4//3//1024,'KB')
