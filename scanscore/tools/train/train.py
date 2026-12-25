import torch,json,time,sys,math,random,os,torch.nn.functional as F
from net import Net
torch.set_num_threads(3);torch.manual_seed(1);random.seed(1)
def load(n):
    j=json.load(open(f'work/{n}.json'));im=torch.from_file(f'work/{n}.img',size=os.path.getsize(f'work/{n}.img'),dtype=torch.uint8);sg=torch.from_file(f'work/{n}.seg',size=os.path.getsize(f'work/{n}.seg'),dtype=torch.uint8);return j,im,sg
H=160
def crop(D,CW=256):
    j,im,sg=D;W,o,so,c=random.choice(j['idx']);x=random.randrange(0,max(1,W-CW+1),2) if W>CW else 0
    if random.random()<.25:x=0
    w=min(CW,W);a=torch.zeros(H,CW);a[:,:w]=im[o:o+W*H].view(H,W)[:,x:x+w].float()/255
    s=torch.zeros(H//2,CW//2,dtype=torch.uint8);s[:,:w//2]=sg[so:so+W*H//4].view(H//2,W//2)[:,x//2:x//2+w//2]
    return a,s,[(k,(X-x)/2-.5,Y/2-.5) for k,X,Y in c if 0<=X-x<w]
def blur(x,s):
    r=max(1,int(2.5*s+.5));k=torch.exp(-torch.arange(-r,r+1).float()**2/(2*s*s));k/=k.sum();return F.conv2d(F.conv2d(x,k.view(1,1,1,-1),padding=(0,r)),k.view(1,1,-1,1),padding=(r,0))
def aug(x):  # x: B,1,H,W（1 がインク）。バッチを 4 つに分けて別々に汚す
    out=[]
    for q in x.chunk(max(1,len(x)//2)):
        u=random.random;h,w=q.shape[2:]
        if u()<.35:
            f=.5+.45*u();q=F.interpolate(F.interpolate(q,size=(int(h*f),int(w*f)),mode='area' if u()<.5 else 'bilinear'),size=(h,w),mode='bilinear')
        if u()<.6:q=blur(q,.3+.75*u())
        if u()<.45:  # かすれ・にじみ
            n=F.interpolate(torch.randn(len(q),1,h//random.choice([2,4,8]),w//random.choice([2,4,8])),size=(h,w),mode='bilinear');q=q*(1+(.1+.45*u())*n).clamp(0,1.6)
        if u()<.75:t=.2+.42*u();g=3+12*u();q=torch.sigmoid((q-t)*g);q=(q-1/(1+math.exp(t*g)))/(1/(1+math.exp(-(1-t)*g))-1/(1+math.exp(t*g)))
        if u()<.5:q=q+torch.randn_like(q)*(.02+.13*u())
        if u()<.3:q=torch.maximum(q,(torch.rand_like(q)>1-.0015*u()).float());q=blur(q,.45) if u()<.7 else q
        if u()<.15:q=q*(torch.rand_like(q)>.03*u())
        if u()<.2:q=q+.25*u()*F.interpolate(torch.rand(len(q),1,5,9),size=(h,w),mode='bilinear')
        out.append(q*(.8+.3*u()))
    return torch.cat(out).clamp(0,1)
OX,OY=[g.flatten() for g in torch.meshgrid(torch.arange(-2,3),torch.arange(-2,3),indexing='xy')]
def target(cs,K,h,w):
    q=torch.tensor([(b,k,x,y) for b,c in enumerate(cs) for k,x,y in c]);t=torch.zeros(len(cs)*K*h*w)
    if len(q):
        xi=q[:,2].round()[:,None]+OX;yi=q[:,3].round()[:,None]+OY;g=.9*torch.exp(-((xi-q[:,2:3])**2+(yi-q[:,3:4])**2)/(2*.75**2));g[:,12]=1.
        ok=(xi>=0)&(xi<w)&(yi>=0)&(yi<h);i=((q[:,0:1]*K+q[:,1:2])*h+yi)*w+xi;t.scatter_reduce_(0,i[ok].long(),g[ok],'amax')
    return t.view(len(cs),K,h,w)
@torch.no_grad()
def lossf(o,t,s,K):
    """損失と、出力に対する勾配をまとめて求める（自動微分より速い）"""
    p=torch.sigmoid(o[:,:K]).clamp_(1e-6,1-1e-6);q=1-p;pos=t==1;n=pos.sum().clamp(min=1);p2=p*p;ln=torch.log(q);w=(1-t).pow_(2).pow_(2)
    G=w*(p2*p-2*p2*q*ln);L=-(w*p2*ln).sum();pp=p[pos];qq=1-pp;G[pos]=2*pp*qq*qq*pp.log()-qq**3;L=(L-(qq*qq*pp.log()).sum())/n
    m=torch.stack([(s>>i)&1 for i in range(4)],1).float();z=torch.sigmoid(o[:,K:]).clamp_(1e-5,1-1e-5);wt=1+2*m;N=m.numel();B=-(wt*(m*z.log()+(1-m)*(1-z).log())).sum()/N
    I=(z*m).sum((0,2,3),keepdim=True);U=z.sum((0,2,3),keepdim=True)+m.sum((0,2,3),keepdim=True)+1;D=(1-(2*I+1)/U).mean();gd=-(2*m*U-(2*I+1))/(U*U)/4*z*(1-z)
    return L,2*B+D,torch.cat([G/n,2*wt*(z-m)/N+gd],1)
if __name__=='__main__':
    mins=float(sys.argv[1]);out=sys.argv[2];init=sys.argv[3] if len(sys.argv)>3 and sys.argv[3]!='-' else None;lr0=float(sys.argv[4]) if len(sys.argv)>4 else 3e-3
    Ds=[load(n) for n in sys.argv[5].split(',')] if len(sys.argv)>5 else [load('tr1')];K=len(Ds[0][0]['cls']);net=Net(K);
    if init:net.load_state_dict(torch.load(init)['m'])
    print('params',sum(p.numel() for p in net.parameters()),flush=True)
    opt=torch.optim.AdamW(net.parameters(),lr=lr0,weight_decay=1e-3);ema={k:v.clone() for k,v in net.state_dict().items()};t0=time.time();it=0;m1=m2=0.;B=8;last=t0
    while time.time()-t0<mins*60:
        fr=(time.time()-t0)/(mins*60);lr=lr0*min(1,(it+1)/200)*(.5+.5*math.cos(math.pi*fr))+1e-5
        for g in opt.param_groups:g['lr']=lr
        b=[crop(random.choice(Ds)) for _ in range(B)];x=aug(torch.stack([a for a,_,_ in b])[:,None]);s=torch.stack([s for _,s,_ in b]);t=target([c for _,_,c in b],K,H//2,x.shape[3]//2)
        o=net(x);a,c,g=lossf(o,t,s,K);o.backward(g);torch.nn.utils.clip_grad_norm_(net.parameters(),5.);opt.step();opt.zero_grad(set_to_none=True);it+=1;z=.98;m1=z*m1+(1-z)*a.item();m2=z*m2+(1-z)*c.item()
        d=min(.998,it/(it+20))
        for k,v in net.state_dict().items():
            if v.dtype.is_floating_point:ema[k].mul_(d).add_(v,alpha=1-d)
            else:ema[k].copy_(v)
        if it%50==0 and time.time()-last>60 or it==20:last=time.time();print(f'{(last-t0)/60:.1f}m it{it} heat {m1:.3f} seg {m2:.3f} lr {lr:.5f}',flush=True);torch.save({'m':ema,'K':K},out)
    torch.save({'m':ema,'K':K},out);print('done',it,flush=True)
