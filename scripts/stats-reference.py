# Generates src/stats/__fixtures__/scipy-reference.json (SciPy 1.18). Run: python3 scripts/stats-reference.py > src/stats/__fixtures__/scipy-reference.json
import numpy as np, scipy.stats as st, json
r = lambda x: float(repr(float(x)) and float(x))
bw=[82.4,63.1,91.7,58.9,77.2,68.4,99.5,61.0,85.3,71.6,88.0,55.4,93.2,66.7]
pre=[140,85,160,72.5,130,90,175,80,147.5,97.5,150,None,155,82.5]
post=[150,92.5,162.5,75,142.5,100,177.5,80,160,105,155,70,165,85]
prog=list("AABBAABBAABBAB")
out={}
x=np.array(bw)
out['desc']=dict(mean=x.mean(),sd=x.std(ddof=1),var=x.var(ddof=1),sem=st.sem(x),median=np.median(x),q1=np.quantile(x,.25),q3=np.quantile(x,.75),skew=st.skew(x,bias=False),kurt=st.kurtosis(x,bias=False))
idx=[i for i in range(14) if pre[i] is not None]
xb=np.array([bw[i] for i in idx]); yp=np.array([pre[i] for i in idx])
pr=st.pearsonr(xb,yp); sp=st.spearmanr(xb,yp)
out['pearson']=dict(r=pr.statistic,p=pr.pvalue,n=len(idx))
out['spearman']=dict(r=sp.statistic,p=sp.pvalue)
lr=st.linregress(xb,yp); n=len(idx); tc=st.t.ppf(.975,n-2)
out['reg']=dict(slope=lr.slope,intercept=lr.intercept,se_slope=lr.stderr,se_int=lr.intercept_stderr,r2=lr.rvalue**2,p=lr.pvalue,ci_lo=lr.slope-tc*lr.stderr,ci_hi=lr.slope+tc*lr.stderr)
# band at x=80
yhat=lr.intercept+lr.slope*80; res=yp-(lr.intercept+lr.slope*xb); s=np.sqrt((res**2).sum()/(n-2)); h=tc*s*np.sqrt(1/n+(80-xb.mean())**2/((xb-xb.mean())**2).sum())
out['reg']['band80']=[yhat-h,yhat+h]
A=[post[i] for i in range(14) if prog[i]=='A']; B=[post[i] for i in range(14) if prog[i]=='B']
w=st.ttest_ind(A,B,equal_var=False); 
out['welch']=dict(t=w.statistic,df=w.df,p=w.pvalue,ci=list(w.confidence_interval()))
pt=st.ttest_rel([pre[i] for i in idx],[post[i] for i in idx]); out['paired']=dict(t=pt.statistic,df=pt.df,p=pt.pvalue,ci=list(pt.confidence_interval()))
sA=np.std(A,ddof=1); sB=np.std(B,ddof=1); nA=len(A); nB=len(B)
out['cohen']=(np.mean(A)-np.mean(B))/np.sqrt(((nA-1)*sA**2+(nB-1)*sB**2)/(nA+nB-2))
g1=[4.2,5.1,6.3,5.5,4.8]; g2=[6.1,6.8,7.2,5.9,6.6,7.0]; g3=[5.0,5.4,4.9,6.0]
f=st.f_oneway(g1,g2,g3); out['anova']=dict(f=f.statistic,p=f.pvalue)
k=st.kruskal(g1,g2,g3); out['kruskal']=dict(h=k.statistic,p=k.pvalue)
mw=st.mannwhitneyu(g1,g2,method='exact',alternative='two-sided'); out['mw_exact']=dict(u=mw.statistic,p=mw.pvalue)
t1=[1,2,2,3,4,4,4,5,7]; t2=[3,4,5,5,6,6,8,9]
mw2=st.mannwhitneyu(t1,t2,method='asymptotic',use_continuity=True,alternative='two-sided'); out['mw_ties']=dict(u=mw2.statistic,p=mw2.pvalue)
big1=list(range(1,61)); big2=[v+0.5 for v in range(20,80)]
mw3=st.mannwhitneyu(big1,big2,method='asymptotic',use_continuity=True); out['mw_big']=dict(u=mw3.statistic,p=mw3.pvalue)
sp2=st.spearmanr(t1[:8],t2); out['spearman_ties']=dict(r=sp2.statistic,p=sp2.pvalue)
rng=np.random.default_rng(42)
sw={}
for name,data in dict(n3=[1.0,2.0,4.0],n5=[2.1,3.4,1.9,5.6,4.4],n8=[1,2,3,4,5,6,7,30],bw=bw,unif30=list(np.round(rng.uniform(0,10,30),3)),norm50=list(np.round(rng.normal(5,2,50),3)),exp200=list(np.round(rng.exponential(1,200),4))).items():
  s_=st.shapiro(data); sw[name]=dict(data=[float(v) for v in data],w=s_.statistic,p=s_.pvalue)
out['shapiro']=sw
out['special']=dict(
 tcdf=[[t,d,st.t.cdf(t,d)] for t,d in [(0.5,3),(-2.1,10),(1.96,1000),(3.5,4.5),(-0.3,1)]],
 ttwo=[[t,d,2*st.t.sf(abs(t),d)] for t,d in [(12.0,5),(40.0,30),(2.0,2)]],
 tq=[[p,d,st.t.ppf(p,d)] for p,d in [(.975,12),(.975,2),(.995,30),(.025,7.3)]],
 fup=[[f_,a,b,st.f.sf(f_,a,b)] for f_,a,b in [(3.2,2,12),(10,1,40),(0.5,4,7)]],
 chi=[[x_,k_,st.chi2.sf(x_,k_)] for x_,k_ in [(5.99,2),(20,10),(0.3,1)]],
 nq=[[p,st.norm.ppf(p)] for p in [1e-10,0.001,0.025,0.3,0.5,0.9,0.999999]],
 ncdf=[[z,st.norm.cdf(z)] for z in [-8,-3,-1.2,0,0.7,2.5]],
 lgam=[[x_,float(__import__('math').lgamma(x_))] for x_ in [0.1,0.5,1,3.7,10,171.3]],
)
def conv(o):
  if isinstance(o,dict): return {k:conv(v) for k,v in o.items()}
  if isinstance(o,(list,tuple)): return [conv(v) for v in o]
  if isinstance(o,(np.floating,float)): return float(o)
  if isinstance(o,(np.integer,int)): return int(o)
  return o
print(json.dumps(conv(out),indent=1))
