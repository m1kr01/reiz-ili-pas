#include "sol3.h"
static const char B[]="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
static int q3(Nd*d,int h){double f[4]={0};int o[4],s=0;for(int a=0;a<d->n;a++)f[a]=d->s[a][h]<.06?0:d->s[a][h];double t=f[0]+f[1]+f[2]+f[3];int m=0;for(int a=0;a<4;a++){o[a]=(int)(f[a]/t*10+.5);s+=o[a];if(f[a]>f[m])m=a;}o[m]+=10-s;return o[1]*121+o[2]*11+o[3];}
static void mix(FILE*f,Nd*d){for(int h=0;h<H;h++){int v=q3(d,h);fputc(B[v>>6],f);fputc(B[v&63],f);}}
static void evs(FILE*f,V*q,Nd*d){for(int h=0;h<H;h++){double b=-1e9;for(int a=1;a<d->n;a++)if(d->on[a]&&q[a][h]>b)b=q[a][h];int v=(int)floor(31.5+7.5*asinh((b-q[0][h])*8));fputc(B[v<0?0:v>63?63:v],f);}}
// ./gen3 <анте 0|1> <BF> <стек> -> rows_<анте>_<BF*100>_<стек>.txt : строки «ключ микс [выгода]»
static FILE*f;
static void key(const char*p,int i,int j,double S){if(j<0)fprintf(f,"%s%d_%g ",p,i,S);else fprintf(f,"%s%d%d_%g ",p,i,j,S);}
static void pair(Gm*g,const char*o,int i,int j,double S){Pr*q=&g->P[i][j];char b[4];const char*pre=HU?"H":"";
 sprintf(b,"%s%s",pre,o);key(b,i,j,S);mix(f,&q->J);fputc(' ',f);evs(f,q->evq,&q->J);fputc('\n',f);if(*o=='b')return;
 sprintf(b,"%st",pre);key(b,i,j,S);mix(f,S<=25?&q->IA:&q->I3);fputc('\n',f);
 int t4=q->I3.on[2];sprintf(b,"%sf",pre);key(b,i,j,S);mix(f,t4?&q->J4:&q->J3A);fputc('\n',f);}
int main(int c,char**v){load();Par p;FILE*z=fopen("par.txt","r");for(int i=0;i<NP;i++)if(fscanf(z,"%lf",(double*)&p+i)!=1)return 1;fclose(z);
 AN=atoi(v[1]);BF=atof(v[2]);double S=atof(v[3]);char nm[60];sprintf(nm,"rows_%s_%d_%g.txt",v[1],(int)(BF*100+.5),S);f=fopen(nm,"w");static Gm g;
 for(HU=0;HU<2;HU++)for(int b=0;b<2;b++){BIG=b?3:0;setup(&g,&p,S);solve(&g,&p,500);
  if(!b){for(int i=HU?7:0;i<8;i++){key(HU?"Ho":"o",i,-1,S);mix(f,&g.R[i]);fputc(' ',f);evs(f,g.rq[i],&g.R[i]);fputc('\n',f);}
   fprintf(f,"%sl_%g ",HU?"H":"",S);mix(f,&g.BL);fputc('\n',f);
   printf("an%s bf%g S%g hu%d:",v[1],BF,S,HU);for(int i=0;i<8;i++)printf(" %.0f",100-frq(g.R[i].s[0],0));puts("");}
  for(int i=HU?7:0;i<8;i++)for(int j=i+1;j<9;j++)pair(&g,b?"b":"r",i,j,S);fre(&g);}
 fclose(f);}
