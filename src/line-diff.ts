// Bounded LCS line comparison. For larger matrices explicitly return unavailable.
export function lineDiff(saved:string,current:string){
 const a=saved.split('\n'),b=current.split('\n'),n=a.length,m=b.length;
 if((n+1)*(m+1)>300000)return {available:false as const,reason:'Line comparison exceeds work limit'};
 const cols=m+1,dp=new Uint32Array((n+1)*cols);
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i*cols+j]=a[i]===b[j]?1+dp[(i+1)*cols+j+1]:Math.max(dp[(i+1)*cols+j],dp[i*cols+j+1]);
 const removed:number[]=[],added:number[]=[];let i=0,j=0;
 while(i<n&&j<m){if(a[i]===b[j]){i++;j++;}else if(dp[(i+1)*cols+j]>=dp[i*cols+j+1])removed.push(i++);else added.push(j++);}
 while(i<n)removed.push(i++);while(j<m)added.push(j++);
 return {available:true as const,removed,added};
}
