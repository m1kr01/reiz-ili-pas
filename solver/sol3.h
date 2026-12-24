#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define H 169
typedef float V[H];
// sol2.h + ICM (BF = во сколько раз потеря фишки дороже выигрыша) + один на один (HU: SB = баттон, ходит последним)
static double AN=1,BIG=0,BF=1;static int HU=0;static float E[H][H],N[H][H],NT;static double cw[H];
typedef struct{double pos,suit,conn,high,init,lam,sq,wake,gam,low,pr,k0,gd,set;}Par;
#define NP 14
// positions: 0..5 = UTG(9max seat1)...; idx: 0 UTG,1 U1,2 U2,3 LJ,4 HJ,5 CO,6 BTN,7 SB,8 BB
enum{SB=7,BB=8};
static void load(){FILE*f=fopen("eq.bin","rb");if(fread(E,4,H*H,f)&&fread(N,4,H*H,f)){}fclose(f);for(int h=0;h<H;h++){int a=h/13,b=h%13;cw[h]=a==b?6:b>a?4:12;}}
static double play(const Par*p,int h){int a=h/13,b=h%13,hi=a<b?a:b,lo=a<b?b:a,g=lo-hi;double x=0;
 if(a==b)return p->pr+p->set*a/12.0;
 if(b>a)x+=p->suit;
 int gg=g; double c=gg==1?1:gg==2?.7:gg==3?.4:gg==4?.15:0; if(hi==0&&lo>=9)c=.4; x+=p->conn*c;
 x+=p->high*((12-hi)+(12-lo)-12)/12.0;
 if(a>b&&g>2){double q=(lo-3)/5.0;x-=p->low*(q<0?0:q>1?1:q);} return x;}
// share matrix for player A vs B: value to A = pot*share (A row)
static void share(const Par*p,float (*M)[H],float (*Mr)[H],double inv,double pot,double beh,int aIP,int aInit){double L=inv+(beh<.6*pot?beh:.6*pot),pen=(BF-1)*L*L/(inv+beh);double spr=beh/pot,k=spr/(spr+p->k0);static double ra[H],rb[H];
 for(int h=0;h<H;h++){double q=play(p,h);ra[h]=exp(k*(q+(aIP?p->pos:-p->pos)+(aInit>0?p->init:aInit<0?-p->init:0)));rb[h]=exp(k*(q-(aIP?p->pos:-p->pos)-(aInit>0?p->init:aInit<0?-p->init:0)));}
 for(int i=0;i<H;i++)for(int j=0;j<H;j++){double e=E[i][j];double s=e*ra[i]/(e*ra[i]+(1-e)*rb[j])+p->lam*k*(e-.5);M[i][j]=pot*s-pen*(1-e);Mr[i][j]=pot*(1-s)-pen*e;}}
static void mv(V o,float (*M)[H],const V w){for(int i=0;i<H;i++){float s=0;for(int j=0;j<H;j++)s+=M[i][j]*N[i][j]*w[j];o[i]=s/NT;}}
static void mvT(V o,float (*M)[H],const V w){memset(o,0,sizeof(V));for(int i=0;i<H;i++)for(int j=0;j<H;j++)o[j]+=M[i][j]*N[j][i]*w[i];for(int j=0;j<H;j++)o[j]/=NT;}
static void ns(V o,const V w){for(int i=0;i<H;i++){float s=0;for(int j=0;j<H;j++)s+=N[i][j]*w[j];o[i]=s/NT;}}
typedef struct{int n;int on[4];float r[4][H],a[4][H],s[4][H];}Nd;
static void init(Nd*d,int n,int m){memset(d,0,sizeof*d);d->n=n;for(int i=0;i<n;i++)d->on[i]=m>>i&1;}
static void rm(Nd*d){for(int h=0;h<H;h++){float t=0;for(int a=0;a<d->n;a++)t+=d->r[a][h];int c=0;for(int a=0;a<d->n;a++)c+=d->on[a];for(int a=0;a<d->n;a++)d->s[a][h]=d->on[a]?(t>1e-9?d->r[a][h]/t:1.f/c):0;}}
static void upd(Nd*d,V*q,const V reach,int t,V val){for(int h=0;h<H;h++){float v=0;for(int a=0;a<d->n;a++)v+=d->s[a][h]*q[a][h];val[h]=v;for(int a=0;a<d->n;a++)if(d->on[a]){float r=d->r[a][h]+q[a][h]-v;d->r[a][h]=r>0?r:0;d->a[a][h]+=t*(reach[h]+1e-3f)*d->s[a][h];}}}
static void avg(Nd*d){for(int h=0;h<H;h++){float t=0;for(int a=0;a<d->n;a++)t+=d->a[a][h];for(int a=0;a<d->n;a++)d->s[a][h]=t>0?d->a[a][h]/t:(a==0);}}
static double frq(const V s,const float*w){double a=0,b=0;for(int h=0;h<H;h++){double c=cw[h]*(w?w[h]:1);a+=c*s[h];b+=c;}return b?100*a/b:0;}
// ---- game
typedef struct{int i,j;double r,t,f,d,bi,bj;int ip3;// sizes
 Nd J,I3,J4,I5,IA,J3A,JA; // J vs open; I vs 3bet; J vs 4bet; I vs 5bet jam; I vs direct jam; J vs jam over 3bet; J vs open jam
 float (*mC)[H],(*m3)[H],(*m4)[H],(*rC)[H],(*r3)[H],(*r4)[H];V evq[4];}Pr;
typedef struct{double S;int nseat;Nd R[8];V rq[8][4];Pr P[8][9];
 // limp
 double lr;Nd BL,SR,SA,BA;float(*mL)[H],(*mLR)[H],(*rL)[H],(*rLR)[H];V blq[3];}Gm;
static double osz(double S){return S<=25?2:S<=30?2.1:S<=50?2.2:S<=60?2.3:2.4;}
static float (*alloc())[H]{return malloc(sizeof(float)*H*H);}
static void setup(Gm*g,const Par*p,double S){memset(g,0,sizeof*g);g->S=S;for(int i=0;i<8;i++){int R=S>=14;int A=S<=25;init(&g->R[i],4,1|(R?2:0)|(A?4:0)|((i==SB&&R)?8:0));
  for(int j=i+1;j<9;j++){Pr*q=&g->P[i][j];q->i=i;q->j=j;q->r=BIG>0?BIG:i==SB&&!HU?(S<=20?2.5:3):osz(S);q->bi=i==SB?.5:0;q->bj=j==SB?.5:j==BB?1:0;q->d=AN+(i!=SB&&j!=SB?.5:0)+(j!=BB?1:0);
   int jip=(j<SB)||(i==SB&&!HU);double m=j<SB?(S<=25?2.5:S<=50?3:3.2):j==SB?(S<=25?2.75:S<=50?3.6:4.2):(S<=25?2.75:S<=50?3.8:4.5);if(i==SB&&!HU)m=S<=25?2.5:3;
   q->t=q->r*m;q->f=q->t*(jip?2.4:2.2);int t3=S>=18&&q->t<.42*S,t4=t3&&S>=55;
   init(&q->J,4,3|(t3?4:0)|(S<=42||!t3?8:0));init(&q->I3,4,1|2|(t4?4:0)|8);init(&q->J4,3,7);init(&q->I5,2,3);init(&q->IA,2,3);init(&q->J3A,2,3);init(&q->JA,2,3);
   q->mC=alloc();q->m3=alloc();q->m4=alloc();q->rC=alloc();q->r3=alloc();q->r4=alloc();share(p,q->mC,q->rC,q->r,2*q->r+q->d,S-q->r,!jip,1);if(t3)share(p,q->m3,q->r3,q->t,2*q->t+q->d,S-q->t,!jip,-1);if(t4)share(p,q->m4,q->r4,q->f,2*q->f+q->d,S-q->f,!jip,1);}}
 g->lr=S<=25?3:3.5;init(&g->BL,3,3|(S<=25?4:0));init(&g->SR,3,3|(S<=50?4:0));init(&g->SA,2,3);init(&g->BA,2,3);g->mL=alloc();g->mLR=alloc();g->rL=alloc();g->rLR=alloc();share(p,g->mL,g->rL,1,2+AN,S-1,HU,0);share(p,g->mLR,g->rLR,g->lr,2*g->lr+AN,S-g->lr,HU,-1);}
static void fre(Gm*g){for(int i=0;i<8;i++)for(int j=i+1;j<9;j++){free(g->P[i][j].mC);free(g->P[i][j].m3);free(g->P[i][j].m4);free(g->P[i][j].rC);free(g->P[i][j].r3);free(g->P[i][j].r4);}free(g->mL);free(g->mLR);free(g->rL);free(g->rLR);}
#define F(h) for(int h=0;h<H;h++)
static V one;
static void prod(V o,const V a,const V b){F(h)o[h]=a[h]*b[h];}
static void allin(V o,const V w,double S,double d,V nw){mv(o,E,w);ns(nw,w);F(h)o[h]=o[h]*(S+d)-BF*S*(nw[h]-o[h]);}
static void step(Gm*g,const Par*p,int t){double S=g->S;static V tot;ns(tot,one);
 for(int i=0;i<8;i++){rm(&g->R[i]);for(int j=i+1;j<9;j++){Pr*q=&g->P[i][j];rm(&q->J);rm(&q->I3);rm(&q->J4);rm(&q->I5);rm(&q->IA);rm(&q->J3A);rm(&q->JA);}}rm(&g->BL);rm(&g->SR);rm(&g->SA);rm(&g->BA);
 for(int i=0;i<8;i++){Nd*R=&g->R[i];V surv,survA,evR,evA;F(h){surv[h]=survA[h]=1;evR[h]=evA[h]=0;}
  for(int j=i+1;j<9;j++){Pr*q=&g->P[i][j];double r=q->r,tt=q->t,f=q->f,d=q->d;V nw,x,y,z,w,w2,val;V k[4];
   int beh=8-j;double sq=j<SB?1-pow(1-p->sq,beh):0,wk=j<BB?1-pow(1-p->wake,beh):0,G0=p->gam+p->gd*log(S/20),G=G0>1.1?1.1:G0,gam=j<SB?G:j==SB?(G+1)/2:1;
   // ---- opener side
   if(R->on[1]){V fo;ns(fo,q->J.s[0]);V acc;F(h)acc[h]=0;
    mv(x,q->mC,q->J.s[1]);ns(nw,q->J.s[1]);F(h)acc[h]+=x[h]-r*nw[h];
    if(q->J.on[2]){V n3;ns(n3,q->J.s[2]);F(h)k[0][h]=-r*n3[h];mv(k[1],q->m3,q->J.s[2]);F(h)k[1][h]-=tt*n3[h];
     if(q->I3.on[2]){prod(w,q->J.s[2],q->J4.s[0]);ns(x,w);F(h)k[2][h]=(tt+d)*x[h];prod(w,q->J.s[2],q->J4.s[1]);mv(y,q->m4,w);ns(x,w);F(h)k[2][h]+=y[h]-f*x[h];
      prod(w,q->J.s[2],q->J4.s[2]);V s5[2];ns(x,w);F(h)s5[0][h]=-f*x[h];allin(s5[1],w,S,d,nw);prod(w2,R->s[1],q->I3.s[2]);upd(&q->I5,s5,w2,t,val);F(h)k[2][h]+=val[h];}else F(h)k[2][h]=0;
     prod(w,q->J.s[2],q->J3A.s[0]);ns(x,w);prod(w,q->J.s[2],q->J3A.s[1]);allin(y,w,S,d,nw);F(h)k[3][h]=(tt+d)*x[h]+y[h];
     upd(&q->I3,k,R->s[1],t,val);F(h)acc[h]+=val[h];}
    if(q->J.on[3]){V s2[2];ns(x,q->J.s[3]);F(h)s2[0][h]=-r*x[h];allin(s2[1],q->J.s[3],S,d,nw);upd(&q->IA,s2,R->s[1],t,val);F(h)acc[h]+=val[h];}
    F(h){evR[h]+=surv[h]*acc[h]/tot[h];surv[h]*=fo[h]/tot[h];}}
   if(R->on[2]){V fo;ns(fo,q->JA.s[0]);allin(y,q->JA.s[1],S,d,nw);F(h){evA[h]+=survA[h]*y[h]/tot[h];survA[h]*=fo[h]/tot[h];}}
   // ---- responder side; opener reach
   if(R->on[1]){V nr;ns(nr,R->s[1]);F(h)k[0][h]=-q->bj*nr[h];
    // call
    {V a;F(a_)a[a_]=R->s[1][a_];static float dummy;(void)dummy;V sh;// responder share = pot - opener share
     mvT(sh,q->rC,a);F(h)k[1][h]=(1-sq)*gam*sh[h]-r*nr[h];}
    if(q->J.on[2]){prod(w,R->s[1],q->I3.s[0]);ns(x,w);F(h)k[2][h]=(r+d)*x[h];
     prod(w,R->s[1],q->I3.s[1]);mvT(y,q->r3,w);ns(x,w);F(h)k[2][h]+=y[h]-tt*x[h];
     if(q->I3.on[2]){prod(w,R->s[1],q->I3.s[2]);ns(x,w);V s4[3];F(h)s4[0][h]=-tt*x[h];mvT(y,q->r4,w);F(h)s4[1][h]=y[h]-f*x[h];
      prod(w2,w,q->I5.s[0]);ns(z,w2);prod(w2,w,q->I5.s[1]);allin(s4[2],w2,S,d,nw);F(h)s4[2][h]+=(f+d)*z[h];upd(&q->J4,s4,q->J.s[2],t,val);F(h)k[2][h]+=val[h];}
     prod(w,R->s[1],q->I3.s[3]);V s2[2];ns(x,w);F(h)s2[0][h]=-tt*x[h];allin(s2[1],w,S,d,nw);upd(&q->J3A,s2,q->J.s[2],t,val);F(h)k[2][h]+=val[h];
     F(h){double st=E[h][28]*.55+E[h][1]*.45;double lo=-tt,ai=st*(S+d+r)-BF*(1-st)*S;k[2][h]=(1-wk)*k[2][h]+wk*nr[h]*(ai>lo?ai:lo);}}
    if(q->J.on[3]){prod(w,R->s[1],q->IA.s[0]);ns(x,w);prod(w,R->s[1],q->IA.s[1]);allin(y,w,S,d,nw);F(h){double st=E[h][28]*.55+E[h][1]*.45;k[3][h]=(1-wk)*((r+d)*x[h]+y[h])+wk*nr[h]*(st*(S+d+r)-BF*(1-st)*S);}}
    upd(&q->J,k,one,t,val);for(int a=0;a<4;a++)F(h)q->evq[a][h]=k[a][h]/(nr[h]+1e-9);}
   if(R->on[2]){V nr;ns(nr,R->s[2]);V s2[2];F(h)s2[0][h]=-q->bj*nr[h];allin(s2[1],R->s[2],S,d,nw);F(h){double st=E[h][28]*.55+E[h][1]*.45;s2[1][h]=(1-wk*.7)*s2[1][h]+wk*.7*nr[h]*((st*.8)*(2*S+d)-BF*(1-st*.8)*S);}upd(&q->JA,s2,one,t,val);}
  }
  double steal=(i==SB?1:1.5)+AN;V k[4];F(h){k[0][h]=i==SB?-.5:0;k[1][h]=evR[h]+surv[h]*steal;k[2][h]=evA[h]+survA[h]*steal;k[3][h]=0;}
  if(R->on[3]){double L=g->lr;V x,y,w,w2,nw,val;// limp tree, dead=1
   V c;ns(x,g->BL.s[0]);mv(c,g->mL,g->BL.s[0]);F(h)c[h]-=x[h];
   V s3[3];ns(x,g->BL.s[1]);F(h)s3[0][h]=-x[h];mv(s3[1],g->mLR,g->BL.s[1]);F(h)s3[1][h]-=L*x[h];prod(w,g->BL.s[1],g->BA.s[0]);ns(y,w);prod(w,g->BL.s[1],g->BA.s[1]);allin(s3[2],w,S,AN,nw);F(h)s3[2][h]+=(L+AN)*y[h];upd(&g->SR,s3,R->s[3],t,val);F(h)c[h]+=val[h];
   if(g->BL.on[2]){V s2[2];ns(x,g->BL.s[2]);F(h)s2[0][h]=-x[h];allin(s2[1],g->BL.s[2],S,AN,nw);upd(&g->SA,s2,R->s[3],t,val);F(h)c[h]+=val[h];}
   F(h)k[3][h]=c[h]/tot[h];
   V b[3],nr;ns(nr,R->s[3]);mvT(y,g->rL,R->s[3]);F(h)b[0][h]=y[h]-nr[h];
   prod(w,R->s[3],g->SR.s[0]);ns(x,w);F(h)b[1][h]=(1+AN)*x[h];prod(w,R->s[3],g->SR.s[1]);ns(x,w);mvT(y,g->rLR,w);F(h)b[1][h]+=y[h]-L*x[h];
   prod(w,R->s[3],g->SR.s[2]);V s2[2];ns(x,w);F(h)s2[0][h]=-L*x[h];allin(s2[1],w,S,AN,nw);upd(&g->BA,s2,g->BL.s[1],t,val);F(h)b[1][h]+=val[h];
   prod(w,R->s[3],g->SA.s[0]);ns(x,w);prod(w2,R->s[3],g->SA.s[1]);allin(b[2],w2,S,AN,nw);F(h)b[2][h]+=(1+AN)*x[h];upd(&g->BL,b,one,t,val);for(int a=0;a<3;a++)F(h)g->blq[a][h]=b[a][h]/(nr[h]+1e-9);}
  V val;upd(R,k,one,t,val);memcpy(g->rq[i],k,sizeof k);}}
static void solve(Gm*g,const Par*p,int T){F(h)one[h]=1;V x;ns(x,one);NT=1;for(int t=1;t<=T;t++)step(g,p,t);
 // final pass with averages for EVs
 for(int i=0;i<8;i++){avg(&g->R[i]);for(int j=i+1;j<9;j++){Pr*q=&g->P[i][j];avg(&q->J);avg(&q->I3);avg(&q->J4);avg(&q->I5);avg(&q->IA);avg(&q->J3A);avg(&q->JA);}}avg(&g->BL);avg(&g->SR);avg(&g->SA);avg(&g->BA);}
