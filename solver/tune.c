#include "sol.h"
static double sc(double a,double b,double w){double d=(a-b);return w*d*d;}
static int hi(const char*s){const char*R="AKQJT98765432";int a=strchr(R,s[0])-R,b=strchr(R,s[1])-R;return s[2]=='o'?b*13+a:a*13+b;}
static double anc(const char*s,Nd*d,int m,double w,int pr,const char*nm){double c=0;char h[5];double v;int n;while(sscanf(s,"%4s %lf%n",h,&v,&n)==2){s+=n;int k=hi(h);double x=0;for(int a=0;a<d->n;a++)if(m>>a&1)x+=d->s[a][k];double q=x-v;c+=w*q*q;if(pr&&fabs(q)>.45)printf(" %s:%s %.1f/%.1f",nm,h,x,v);}return c;}
double cost(const Par*p,int T,int pr){double c=0;double D[3]={20,40,100};
 double tr[3][6]={{17.4,19.4,22,25.8,31.7,41.5},{17.7,19.8,23.7,28.3,37,51.7},{16.5,18.8,22.5,27.6,36,54}};
 for(int k=0;k<3;k++){static Gm g;setup(&g,p,D[k]);solve(&g,p,T);if(pr)printf("S=%g RFI ",D[k]);
  for(int i=1;i<7;i++){double x=100-frq(g.R[i].s[0],0);c+=sc(x,tr[k][i-1],1);if(pr)printf("%.1f(%.1f) ",x,tr[k][i-1]);}
  if(pr){printf(" SB f%.0f r%.0f a%.0f l%.0f\n",frq(g.R[7].s[0],0),frq(g.R[7].s[1],0),frq(g.R[7].s[2],0),frq(g.R[7].s[3],0));}
  c+=sc(frq(g.R[7].s[0],0),k==0?15:k==1?16:10,.3);
  #define J(i,j,a) frq(g.P[i][j].J.s[a],0)
  if(k==1){double tc[7]={50.4,52.8,55.4,56,59.5,62.9,59.1},t3[7]={6.6,7.2,8.5,10.1,12.7,17.2,13.2};for(int i=1;i<8;i++){double a=J(i,8,1),b=J(i,8,2)+J(i,8,3);c+=sc(a,tc[i-1],.25)+sc(b,t3[i-1],.6);if(pr)printf(" BBv%d c%.0f(%.0f) 3b%.1f(%.1f)",i,a,tc[i-1],b,t3[i-1]);}if(pr)puts("");}
  if(k==0){int a[6]={2,4,5,6,6,6},b[6]={1,1,1,1,4,5};double tt[6][2]={{.5,7.4},{1.5,7.8},{3.7,7.7},{5.4,8},{4.7,11.5},{3.1,14.6}};for(int z=0;z<6;z++){double x=J(b[z],a[z],1),y=J(b[z],a[z],2)+J(b[z],a[z],3);c+=sc(x,tt[z][0],.7)+sc(y,tt[z][1],.7);if(pr)printf(" %dv%d c%.1f(%.1f) r%.1f(%.1f)",a[z],b[z],x,tt[z][0],y,tt[z][1]);}
   double ts[3][2]={{13.3,9.1},{8.2,17.4},{1,25.8}};int q[3]={1,5,6};for(int z=0;z<3;z++){double x=J(q[z],7,1),y=J(q[z],7,2)+J(q[z],7,3);c+=sc(x,ts[z][0],.4)+sc(y,ts[z][1],.4);if(pr)printf(" SBv%d c%.1f(%.1f) r%.1f(%.1f)",q[z],x,ts[z][0],y,ts[z][1]);}if(pr)puts("");}
  if(k==2){double x=J(1,6,0);c+=sc(x,75.2,1);if(pr)printf(" BTNvUTG f%.1f(75.2) c%.1f 3b%.1f | BBvBTN c%.1f 3b%.1f | BBvUTG c%.1f 3b%.1f\n",x,J(1,6,1),J(1,6,2),J(6,8,1),J(6,8,2),J(1,8,1),J(1,8,2));}
  if(k==1){c+=anc("A8o 0 A9o .3 QTo 0 KTo .2 98s .8 T9s 1 T8s .7 J9s 1 87s .4 44 .5 55 1 A5s 1 A2s .9 K8s .7 K6s .1 JTo 0 A5o 0 KJo 1",&g.R[2],2,12,pr,"U");c+=anc("K2s 1 Q3s .9 54s 1 64s .6 85s .8 95s .7 K7o .8 J8o .6 98o .8 A2o 1 T5s .6 97o .2 K5o 0 Q8o .9 76o .1 Q6o 0",&g.R[6],2,12,pr,"B");
   c+=anc("22 0 33 0 44 0 55 0 66 .1 77 .2 88 .3 TT 1 AJo .8 A7o 0 A5o .2 T9s .3 98s .2 87s .2 65s .1 KQs .9 AQo 1 K6o .1 J7o 0",&g.P[6][8].J,12,12,pr,"BB3");c+=anc("22 1 K2o 1 Q3o .3 J5o .1 72o 0 32s .8 T6o .6 95o .1 84o 0 73s 1 54o 1",&g.P[6][8].J,14,8,pr,"BBd");}
  if(k==0)c+=anc("K2s .2 54s .2 A2o .3 K6s 1 Q5s .8 J7s 1 86s .8 K8o .8 Q9o 1 J9o 1 T9o 1 Q7o 0 87o .1",&g.R[6],6,8,pr,"B20");
  if(k==2){c+=anc("22 .5 55 1 66 1 88 1 99 1 AQs .6 KQs .6 JTs 1 QJs .9 T9s .6 AJs .7 AQo .4",&g.P[1][6].J,2,8,pr,"Bcall");c+=anc("KJo .1 QJo 0 A9o 0 AA 1 AKs 1 72o 0",&g.P[1][6].J,14,8,pr,"Bd");c+=anc("65s 1 54s .8 T9s 1 98s 1 87s .8 76s .8 22 .7 33 .8 A9o .1 A8o 0 KTo .2 QTo 0 K7s .6 A2s 1",&g.R[2],2,12,pr,"U100");}
  if(pr)puts("");
  // UTG vs BTN 3bet etc.
  if(pr){Pr*q=&g.P[6][8];printf(" BTN v BB3b f%.0f c%.0f 4b%.0f a%.0f\n",frq(q->I3.s[0],g.R[6].s[1]),frq(q->I3.s[1],g.R[6].s[1]),frq(q->I3.s[2],g.R[6].s[1]),frq(q->I3.s[3],g.R[6].s[1]));}
  fre(&g);}
 return c;}
int main(int ac,char**av){load();Par p={.pos=.35,.suit=.25,.conn=.2,.high=.1,.init=.1,.lam=.3,.sq=.06,.wake=.035,.gam=.92,.low=.1,.pr=.1,.k0=2,.gd=0.05,.set=.1};double*x=(double*)&p;
 FILE*f=fopen("par.txt","r");if(f){for(int i=0;i<NP;i++)if(fscanf(f,"%lf",x+i)!=1)break;fclose(f);}
 int n=ac>1?atoi(av[1]):0;srand(ac>2?atoi(av[2]):1);double st[NP]={.08,.06,.06,.06,.06,.08,.015,.01,.03,.06,.08,.5,.04,.12};
 double b=cost(&p,90,0);for(int it=0;it<n;it++){Par q=p;double*y=(double*)&q;for(int i=0;i<NP;i++)if(rand()%4==0)y[i]+=st[i]*(rand()/(double)RAND_MAX*2-1)*(it<n/2?1.5:.6);if(y[1]<.05)y[1]=.05;if(y[2]<.03)y[2]=.03;if(y[3]<-.1)y[3]=-.1;if(y[5]<0)y[5]=0;if(y[6]<0)y[6]=0;if(y[7]<.02)y[7]=.02;if(y[8]>1)y[8]=1;if(y[9]<0)y[9]=0;if(y[11]<.3)y[11]=.3;if(y[4]<0)y[4]=0;if(y[0]<.02)y[0]=.02;
  double c=cost(&q,90,0);if(c<b){b=c;p=q;}}
 char nm[40];sprintf(nm,"par%s.txt",ac>2?av[2]:"o");f=fopen(nm,"w");for(int i=0;i<NP;i++)fprintf(f,"%g ",x[i]);fclose(f);
 printf("cost %.1f pars ",b);for(int i=0;i<NP;i++)printf("%g ",x[i]);puts("");cost(&p,400,1);}
