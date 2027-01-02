export function serverFields(row,endpoint){
 const field=k=>typeof row[k]==='string'?row[k].trim().slice(0,80):'';
 return {endpoint,name:field('name'),...(row.imported===true?{imported:true,provider:field('provider'),version:field('version'),download:field('download'),upload:field('upload')}:{})};
}
