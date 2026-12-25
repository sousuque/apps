// 符号付き面積の積算で塗る（アンチエイリアス付き）。形ごとに塗って、濃いほうを残す
export class Ras{constructor(w,h){this.w=w;this.h=h;this.o=new Float32Array(w*h);this.a=new Float32Array((w+2)*h)}
  line(x0,y0,x1,y1){if(y0===y1)return;const w=this.w,h=this.h,a=this.a,W=w+2;let dir=1;if(y0>y1){let t=x0;x0=x1;x1=t;t=y0;y0=y1;y1=t;dir=-1}const dx=(x1-x0)/(y1-y0);if(y0<0){x0-=y0*dx;y0=0}let x=x0;const ye=Math.min(h,Math.ceil(y1));
    for(let y=Math.floor(y0);y<ye;y++){const L=y*W,dy=Math.min(y+1,y1)-Math.max(y,y0);if(dy<=0)continue;const xn=x+dx*dy,d=dy*dir;let a0=x<xn?x:xn,a1=x<xn?xn:x;x=xn;a0=Math.max(0,Math.min(w,a0));a1=Math.max(0,Math.min(w,a1));const f0=Math.floor(a0),i0=f0,i1=Math.ceil(a1);
      if(i1<=i0+1){const m=(a0+a1)/2-f0;a[L+i0]+=d-d*m;a[L+i0+1]+=d*m}else{const s=1/(a1-a0),x0f=a0-f0,A0=.5*s*(1-x0f)*(1-x0f),x1f=a1-i1+1,am=.5*s*x1f*x1f;a[L+i0]+=d*A0;if(i1===i0+2)a[L+i0+1]+=d*(1-A0-am);else{const A1=s*(1.5-x0f);a[L+i0+1]+=d*(A1-A0);for(let q=i0+2;q<i1-1;q++)a[L+q]+=d*s;const A2=A1+(i1-i0-3)*s;a[L+i1-1]+=d*(1-A2-am)}a[L+i1]+=d*am}}}
  fill(cs,seg,segv,th=.25){let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const c of cs)for(const p of c){if(p[0]<x0)x0=p[0];if(p[0]>x1)x1=p[0];if(p[1]<y0)y0=p[1];if(p[1]>y1)y1=p[1]}if(x1<0||y1<0||x0>=this.w||y0>=this.h)return;
    for(const c of cs)for(let i=0,n=c.length;i<n;i++){const p=c[i],q=c[(i+1)%n];this.line(p[0],p[1],q[0],q[1])}
    const W=this.w+2,a=Math.max(0,Math.floor(x0)-1),b=Math.min(this.w,Math.ceil(x1)+2);for(let y=Math.max(0,Math.floor(y0));y<Math.min(this.h,Math.ceil(y1)+1);y++){let s=0;for(let x=a;x<Math.min(W,b+2);x++){s+=this.a[y*W+x];this.a[y*W+x]=0;if(x<this.w){const v=Math.min(1,Math.abs(s)),k=y*this.w+x;if(v>this.o[k])this.o[k]=v;if(seg&&v>.02){const m=(y>>1)*(this.w>>1)+(x>>1);if((x>>1)<(this.w>>1)){segv[m]=Math.max(segv[m]??0,0);seg.add(m,v)}}}}}}
}
