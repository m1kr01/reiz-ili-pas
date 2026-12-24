// 169x169 preflop equity by Monte Carlo
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
static uint64_t s=88172645463325252ULL;static inline uint32_t rn(){s^=s<<13;s^=s>>7;s^=s<<17;return s>>32;}
static inline int str(int m){m=(m<<1)|(m>>12&1);for(int i=13;i>=4;i--)if((m>>(i-4)&31)==31)return i;return 0;}
static inline int top(int m){return 31-__builtin_clz(m);}
static int keep(int m,int k){while(__builtin_popcount(m)>k)m&=m-1;return m;}
int ev(const int*c){int su[4]={0},n1=0,n2=0,n3=0,n4=0;for(int i=0;i<7;i++){int r=1<<(c[i]>>2);su[c[i]&3]|=r;n4|=n3&r;n3|=n2&r;n2|=n1&r;n1|=r;}
 int fl=0;for(int i=0;i<4;i++)if(__builtin_popcount(su[i])>=5)fl=su[i];
 if(fl){int x=str(fl);if(x)return 8<<24|x;}
 if(n4){int q=top(n4);return 7<<24|q<<13|keep(n1&~(1<<q),1);}
 if(n3){int t=top(n3);int r=n2&~(1<<t);if(r)return 6<<24|t<<4|top(r);}
 if(fl)return 5<<24|keep(fl,5);
 int x=str(n1);if(x)return 4<<24|x;
 if(n3){int t=top(n3);return 3<<24|t<<13|keep(n1&~(1<<t),2);}
 if(n2){if(n2&(n2-1)){int p=keep(n2,2);int hi=top(p),lo=top(p&~(1<<hi));return 2<<24|hi<<17|lo<<13|keep(n1&~p,1);}int p=top(n2);return 1<<24|p<<13|keep(n1&~n2,3);}
 return keep(n1,5);}
int main(){static int cb[169][12][2],nc[169];// index r*13+c, r,c 0=A; suited c>r
 for(int a=0;a<13;a++)for(int b=0;b<13;b++){int h=a*13+b,ra=12-a,rb=12-b,k=0;for(int x=0;x<4;x++)for(int y=0;y<4;y++){if(a==b&&x>=y)continue;if(b>a&&x!=y)continue;if(b<a&&x==y)continue;cb[h][k][0]=ra*4+x;cb[h][k][1]=rb*4+y;k++;}nc[h]=k;}
 static float E[169][169],N[169][169];
 for(int i=0;i<169;i++)for(int j=0;j<169;j++){int c=0;for(int a=0;a<nc[i];a++)for(int b=0;b<nc[j];b++){int*x=cb[i][a],*y=cb[j][b];if(x[0]!=y[0]&&x[0]!=y[1]&&x[1]!=y[0]&&x[1]!=y[1])c++;}N[i][j]=(float)c/nc[i];}
 for(int i=0;i<169;i++)for(int j=i;j<169;j++){if(i==j||N[i][j]==0){E[i][j]=E[j][i]=.5;continue;}
  double w=0;int T=40000;for(int t=0;t<T;){int*x=cb[i][rn()%nc[i]],*y=cb[j][rn()%nc[j]];if(x[0]==y[0]||x[0]==y[1]||x[1]==y[0]||x[1]==y[1])continue;
   uint64_t u=1ULL<<x[0]|1ULL<<x[1]|1ULL<<y[0]|1ULL<<y[1];int A[7]={x[0],x[1]},B[7]={y[0],y[1]};for(int k=2;k<7;){int c=rn()%52;if(u>>c&1)continue;u|=1ULL<<c;A[k]=B[k]=c;k++;}
   int p=ev(A),q=ev(B);w+=p>q?1:p==q?.5:0;t++;}
  E[i][j]=w/T;E[j][i]=1-w/T;}
 FILE*f=fopen("eq.bin","wb");fwrite(E,4,169*169,f);fwrite(N,4,169*169,f);fclose(f);
 printf("AA-KK %.3f AKs-QQ %.3f AKo-22 %.3f 76s-AKo %.3f 72o-AA %.3f\n",E[0][14],E[1][28],E[13][168],E[7*13+8][13],E[12*13+7][0]);}
