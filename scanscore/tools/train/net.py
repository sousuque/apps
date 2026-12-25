import torch,torch.nn as nn,torch.nn.functional as F
class DS(nn.Module):
    def __init__(s,a,b,st=1,d=1,k=3):
        super().__init__();s.d=nn.Conv2d(a,a,k,st,d*(k//2),d,groups=a,bias=False);s.p=nn.Conv2d(a,b,1,bias=False);s.n=nn.BatchNorm2d(b);s.res=a==b and st==1
    def forward(s,x):
        y=s.n(s.p(s.d(x)));return F.relu(x+y) if s.res else F.relu(y)
class Net(nn.Module):
    def __init__(s,K,S=4,c=(24,32,64,112)):
        super().__init__();a,b,m,h=c
        s.c0=nn.Conv2d(1,a,5,2,2,bias=False);s.n0=nn.BatchNorm2d(a)
        s.a1=DS(a,b)
        s.b0=DS(b,m,2);s.b1=DS(m,m);s.b2=DS(m,m)
        s.h0=DS(m,h,2);s.h=nn.Sequential(DS(h,h),DS(h,h,1,2),DS(h,h,1,3),DS(h,h,1,2),DS(h,h,1,4),DS(h,h))
        s.u1=nn.Conv2d(h,m,1,bias=False);s.v1=DS(m,m);s.v1b=DS(m,m)
        s.u2=nn.Conv2d(m,b,1,bias=False);s.v2=DS(b,b);s.v3=DS(b,40)
        s.o=nn.Conv2d(40,K+S,1);s.o.bias.data[:K]=-4.6;s.o.bias.data[K:]=-2
    def forward(s,x):
        A=s.a1(F.relu(s.n0(s.c0(x))));B=s.b2(s.b1(s.b0(A)));h=s.h(s.h0(B))
        h=F.interpolate(s.u1(h),scale_factor=2,mode='nearest')[:,:,:B.shape[2],:B.shape[3]]+B
        h=s.v1b(s.v1(h));h=F.interpolate(s.u2(h),scale_factor=2,mode='nearest')[:,:,:A.shape[2],:A.shape[3]]+A
        return s.o(s.v3(s.v2(h)))
