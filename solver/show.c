#include "sol.h"
static const char*RK="AKQJT98765432";
static void grid(const char*t,Nd*d){puts(t);for(int a=0;a<13;a++){for(int b=0;b<13;b++){int h=a*13+b;int m=0;for(int k=1;k<d->n;k++)if(d->s[k][h]>d->s[m][h])m=k;printf("%c%c%c%c%d ",RK[a<b?a:b],RK[a<b?b:a],a==b?' ':b>a?'s':'o',"-CR!"[m],(int)(d->s[m][h]*9.99));}puts("");}}
int main(int c,char**v){load();Par p;FILE*f=fopen("par.txt","r");for(int i=0;i<NP;i++)if(fscanf(f,"%lf",(double*)&p+i)!=1)return 1;static Gm g;double S=atof(v[1]);setup(&g,&p,S);solve(&g,&p,400);
 Nd r=g.R[6];Nd t=r;memcpy(t.s[1],r.s[3],sizeof(V));memcpy(t.s[2],r.s[1],sizeof(V));memcpy(t.s[3],r.s[2],sizeof(V));grid("BTN RFI",&t);r=g.R[2];memcpy(t.s[0],r.s[0],sizeof(V));memcpy(t.s[1],r.s[3],sizeof(V));memcpy(t.s[2],r.s[1],sizeof(V));memcpy(t.s[3],r.s[2],sizeof(V));grid("7max UTG RFI",&t);
 grid("BB v BTN",&g.P[6][8].J);grid("BTN v UTG+2",&g.P[2][6].J);grid("BTN v BB 3b",&g.P[6][8].I3);}
