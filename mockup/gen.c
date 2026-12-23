// Sample season + daily playoff odds. Throwaway mockup data, not the real engine.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#define T 32
#define G 1344
#define D 194
static uint64_t s;static inline uint32_t R(){s^=s<<13;s^=s>>7;s^=s<<17;return s>>32;}
static inline double U(){return R()/4294967296.0;}
static double N(){return sqrt(-2*log(U()+1e-12))*cos(6.2831853*U());}
typedef struct{int h,a,d,r;}Gm; Gm g[G]; // r: 0 home reg,1 home OT,2 home SO,3 away reg,4 away OT,5 away SO
typedef struct{int p,rw,row,w,gp;}Rec;
static inline void app(Rec*x,int h,int a,int r){int w=r<3?h:a,l=r<3?a:h,k=r%3;x[w].p+=2;x[w].w++;if(!k)x[w].rw++;if(k<2)x[w].row++;if(k)x[l].p++;x[h].gp++;x[a].gp++;}
static inline int out(double p){int away=U()>=p;double u=U();return away*3+(u<.77?0:u<.92?1:2);}
static void in(Rec*x,char*q){uint64_t k[T];for(int i=0;i<T;i++)k[i]=((uint64_t)x[i].p<<40)|((uint64_t)x[i].rw<<32)|((uint64_t)x[i].row<<24)|((uint64_t)x[i].w<<16)|(R()&0xffff);
 memset(q,0,T);for(int c=0;c<2;c++){for(int d=0;d<2;d++)for(int n=0;n<3;n++){int b=-1;for(int i=c*16+d*8;i<c*16+d*8+8;i++)if(!q[i]&&(b<0||k[i]>k[b]))b=i;q[b]=1;}
 for(int n=0;n<2;n++){int b=-1;for(int i=c*16;i<c*16+16;i++)if(!q[i]&&(b<0||k[i]>k[b]))b=i;q[b]=1;}}}
int main(int c,char**v){s=strtoull(v[1],0,10)*0x9E3779B97F4A7C15ULL+1;int S=atoi(v[2]);for(int i=0;i<20;i++)R();
 int n=0;for(int i=0;i<T;i++)for(int j=i+1;j<T;j++){int m=i/8==j/8?4:i/16==j/16?3:2;for(int k=0;k<m;k++){int f=(k+(m==3?(i+j):0))&1;g[n++]=(Gm){f?i:j,f?j:i,0,0};}}
 for(int i=n-1;i>0;i--){int j=R()%(i+1);Gm t=g[i];g[i]=g[j];g[j]=t;}
 static char busy[T][D+2];int ld[D+1]={0};for(int i=0;i<n;i++){int b=1;double bs=1e9;for(int d=1;d<=D;d++){int h=g[i].h,a=g[i].a;if(busy[h][d]||busy[a][d])continue;double q=ld[d]+3*(busy[h][d-1]+busy[a][d-1]+busy[h][d+1]+busy[a][d+1])+U()*4;if(q<bs){bs=q;b=d;}}g[i].d=b;busy[g[i].h][b]=busy[g[i].a][b]=1;ld[b]++;}
 double tr[T];for(int i=0;i<T;i++)tr[i]=.33*N();
 for(int i=0;i<n;i++)g[i].r=out(1/(1+exp(-(tr[g[i].h]-tr[g[i].a]+.16))));
 printf("{\"games\":[");for(int i=0;i<n;i++)printf("%s[%d,%d,%d,%d]",i?",":"",g[i].d,g[i].h,g[i].a,g[i].r);printf("],\"odds\":[");
 Rec b[T];memset(b,0,sizeof b);static char root[1<<22];int rl=0;
 for(int d=0;d<=D;d++){ if(d)for(int i=0;i<n;i++)if(g[i].d==d)app(b,g[i].h,g[i].a,g[i].r);
  double rt[T];for(int i=0;i<T;i++){double gp=b[i].gp,wp=gp?b[i].w/gp:.5;rt[i]=2.6*(wp-.5)*gp/(gp+38);}
  int rem[G],m=0,tn[40],tc=0;double pr[G];for(int i=0;i<n;i++)if(g[i].d==d+1){tn[tc++]=m;rem[m++]=i;}for(int i=0;i<n;i++)if(g[i].d>d+1)rem[m++]=i;
  for(int i=0;i<m;i++)pr[i]=1/(1+exp(-(rt[g[rem[i]].h]-rt[g[rem[i]].a]+.16)));
  static int cnt[T],hw[40],ch[40][T],ca[40][T];memset(cnt,0,sizeof cnt);memset(hw,0,sizeof hw);memset(ch,0,sizeof ch);memset(ca,0,sizeof ca);
  for(int q=0;q<S;q++){Rec x[T];memcpy(x,b,sizeof b);int w[40];for(int i=0;i<m;i++){int r=out(pr[i]);if(i<tc)w[i]=r<3;app(x,g[rem[i]].h,g[rem[i]].a,r);}char y[T];in(x,y);
   for(int i=0;i<T;i++)cnt[i]+=y[i];for(int i=0;i<tc;i++){hw[i]+=w[i];for(int t=0;t<T;t++)if(w[i])ch[i][t]+=y[t];else ca[i][t]+=y[t];}}
  printf("%s[",d?",":"");for(int i=0;i<T;i++){int o=lrint(1000.0*cnt[i]/S);if(o<1)o=1;if(o>999)o=999;
   int A=0,B=0,X=0,Y=0,mx=b[i].p+2*(84-b[i].gp);for(int j=0;j<T;j++)if(j!=i&&j/16==i/16){int same=j/8==i/8,can=b[j].p+2*(84-b[j].gp)>=b[i].p,sure=b[j].p>mx;if(same){A+=can;X+=sure;}else{B+=can;Y+=sure;}}
   #define P(z) ((z)>3?(z)-3:0)
   if(A<=2||(A-3)+P(B)<=1)o=1000;if(X>=3&&(X-3)+P(Y)>=2)o=0;if(d==D)o=cnt[i]>S/2?1000:0;printf("%s%d",i?",":"",o);}printf("]");
  rl+=sprintf(root+rl,"%s[",d?",":"");for(int t=0;t<T;t++){rl+=sprintf(root+rl,"%s[",t?",":"");char u[40]={0};for(int k=0;k<5;k++){int bi=-1;double bv=.015;for(int i=0;i<tc;i++)if(!u[i]){double z=fabs((double)ch[i][t]/hw[i]-(double)ca[i][t]/(S-hw[i]));if(z>bv){bv=z;bi=i;}}if(bi<0)break;u[bi]=1;rl+=sprintf(root+rl,"%s%d,%ld,%ld",k?",":"",rem[bi],lrint(1000.0*ch[bi][t]/hw[bi]),lrint(1000.0*ca[bi][t]/(S-hw[bi])));}rl+=sprintf(root+rl,"]");}rl+=sprintf(root+rl,"]");}
 printf("],\"root\":[%s]}",root);}
