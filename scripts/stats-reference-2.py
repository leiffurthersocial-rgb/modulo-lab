# Generates src/stats/__fixtures__/scipy-reference-2.json (Wilcoxon, chi-square, Fisher, RM-ANOVA, Friedman).
import numpy as np, scipy.stats as st, json
out={}
# Wilcoxon signed-rank
a=[12.1,14.3,11.8,15.2,13.4,12.9,16.1,14.8,13.3,12.2]
b=[13.0,14.9,12.5,15.0,14.6,13.75,16.9,15.9,13.05,13.5]
r=st.wilcoxon(a,b,method='exact'); out['wx_exact']=dict(stat=r.statistic,p=r.pvalue)
a2=[1,2,3,4,5,6,7,8,9,10,11,12]; b2=[2,2,5,5,8,7,9,8,12,13,12,15]  # ties & a zero
r=st.wilcoxon(a2,b2,method='approx',correction=True,zero_method='wilcox'); out['wx_ties']=dict(stat=r.statistic,p=r.pvalue)
# chi-square
t=np.array([[12,5,9],[7,14,10]])
c=st.chi2_contingency(t,correction=False); out['chi']=dict(x2=c.statistic,p=c.pvalue,df=int(c.dof))
t2=np.array([[8,2],[1,5]])
c2=st.chi2_contingency(t2,correction=True); out['chi_yates']=dict(x2=c2.statistic,p=c2.pvalue)
f=st.fisher_exact(t2); out['fisher']=dict(p=f.pvalue,odds=f.statistic)
f3=st.fisher_exact([[3,1],[1,3]]); out['fisher2']=dict(p=f3.pvalue)
# repeated-measures (subjects x conditions) complete
X=np.array([[45,50,55],[42,42,45],[36,41,43],[39,35,40],[51,55,59],[44,49,56]],float)
n,k=X.shape; gm=X.mean()
ss_time=n*((X.mean(0)-gm)**2).sum(); ss_subj=k*((X.mean(1)-gm)**2).sum(); ss_tot=((X-gm)**2).sum()
ss_err=ss_tot-ss_time-ss_subj; df1=k-1; df2=(n-1)*(k-1); F=(ss_time/df1)/(ss_err/df2)
out['rm']=dict(F=F,p=st.f.sf(F,df1,df2),df1=df1,df2=df2,eta_p=ss_time/(ss_time+ss_err))
fr=st.friedmanchisquare(*X.T); out['friedman']=dict(q=fr.statistic,p=fr.pvalue)
def conv(o):
  if isinstance(o,dict): return {k:conv(v) for k,v in o.items()}
  if isinstance(o,(list,tuple)): return [conv(v) for v in o]
  if isinstance(o,(np.floating,float)): return float(o)
  if isinstance(o,(np.integer,int)): return int(o)
  return o
print(json.dumps(conv(out),indent=1))
