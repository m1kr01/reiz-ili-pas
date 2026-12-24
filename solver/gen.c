#include "sol2.h"
static const char B[]="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
static double ST[]={8,10,12,15,20,25,30,40,60,100};
static int q3(Nd*d,int h){double f[4]={0};int o[4],s=0;for(int a=0;a<d->n;a++)f[a]=d->s[a][h]<.06?0:d->s[a][h];double t=f[0]+f[1]+f[2]+f[3];int m=0;for(int a=0;a<4;a++){o[a]=(int)(f[a]/t*10+.5);s+=o[a];if(f[a]>f[m])m=a;}o[m]+=10-s;return o[1]*121+o[2]*11+o[3];}
static void mix(FILE*f,Nd*d){for(int h=0;h<H;h++){int v=q3(d,h);fputc(B[v>>6],f);fputc(B[v&63],f);}}
static void evs(FILE*f,V*q,Nd*d){for(int h=0;h<H;h++){double b=-1e9;for(int a=1;a<d->n;a++)if(d->on[a]&&q[a][h]>b)b=q[a][h];int v=(int)floor(31.5+7.5*asinh((b-q[0][h])*8));fputc(B[v<0?0:v>63?63:v],f);}}
int main(int c,char**v){load();Par p;FILE*f=fopen("par.txt","r");for(int i=0;i<NP;i++)if(fscanf(f,"%lf",(double*)&p+i)!=1)return 1;fclose(f);int an=atoi(v[1]);AN=an;char nm[20];sprintf(nm,"ranges%d.json",an);f=fopen(nm,"w");fputs("[",f);int first=1;
 #define KEY(...) do{fprintf(f,first?"\n[\"":",\n[\"");first=0;fprintf(f,__VA_ARGS__);fputs("\",\"",f);}while(0)
 #define SEP fputs("\",\"",f)
 #define END fputs("\"]",f)
 for(int k=0;k<10;k++){double S=ST[k];static Gm g;BIG=0;setup(&g,&p,S);solve(&g,&p,500);
  printf("ante%d S=%g:",an,S);for(int i=0;i<8;i++)printf(" %.1f",100-frq(g.R[i].s[0],0));
  if(S>=15)printf(" | BB def:");for(int i=0;i<8;i++){KEY("o%d_%g",i,S);mix(f,&g.R[i]);SEP;evs(f,g.rq[i],&g.R[i]);END;if(S>=15)printf(" %.0f",100-frq(g.P[i][8].J.s[0],0));}
  if(S>=15){KEY("l_%g",S);mix(f,&g.BL);END;}
  for(int i=0;i<8;i++)for(int j=i+1;j<9;j++){Pr*q=&g.P[i][j];if(S>=15){KEY("r%d%d_%g",i,j,S);mix(f,&q->J);SEP;evs(f,q->evq,&q->J);END;KEY("t%d%d_%g",i,j,S);mix(f,S<=25?&q->IA:&q->I3);END;}
   if(S<=25){KEY("a%d%d_%g",i,j,S);mix(f,&q->JA);END;}}
  fre(&g);
  if(S>=15){BIG=3;setup(&g,&p,S);solve(&g,&p,500);printf(" | 3x:");for(int i=0;i<8;i++){printf(" %.0f",100-frq(g.P[i][8].J.s[0],0));for(int j=i+1;j<9;j++){Pr*q=&g.P[i][j];KEY("b%d%d_%g",i,j,S);mix(f,&q->J);SEP;evs(f,q->evq,&q->J);END;}}fre(&g);}
  puts("");}
 fputs("\n]\n",f);fclose(f);}
