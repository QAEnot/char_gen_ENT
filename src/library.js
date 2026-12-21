import {readScene} from './scene/settings'

const keys={characters:'nova-characters',scenes:'nova-scenes'}
const kinds=Object.keys(keys)
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
function parse(text){
  const data=text===null?{}:JSON.parse(text)
  if(!record(data))throw Error('storage')
  return Object.assign(Object.create(null),data)
}

export function saved(kind){
  return parse(localStorage.getItem(keys[kind]))
}

export function storeProject(kind,name,data){
  const projects=saved(kind)
  projects[name]=data
  localStorage.setItem(keys[kind],JSON.stringify(projects))
}

function validate(kind,name,data,readCharacter){
  if(!record(data)||data.name!==name)throw Error('name')
  if(kind==='scenes')readScene(data,readCharacter)
  else{
    if(data.format!=null)throw Error('format')
    readCharacter(data)
  }
}

// A damaged entry must not block opening or copying the other projects.
export function library(readCharacter){
  const backup={format:'NOVA-library',version:1}
  let skipped=0,unavailable=false
  for(const kind of kinds){
    const projects=backup[kind]=Object.create(null)
    let all
    try{all=saved(kind)}catch{unavailable=true;continue}
    for(const [name,data] of Object.entries(all)){
      try{validate(kind,name,data,readCharacter);projects[name]=data}
      catch{skipped++}
    }
  }
  return {backup,skipped,unavailable}
}

export function planRestore(data,readCharacter){
  if(data?.format!=='NOVA-library'||data.version!==1)throw Error('format')
  const writes=[],counts={skipped:0}
  for(const kind of kinds){
    if(!record(data[kind]))throw Error('format')
    const key=keys[kind],original=localStorage.getItem(key)
    const projects=parse(original)
    counts[kind]=0
    for(const [name,item] of Object.entries(data[kind])){
      validate(kind,name,item,readCharacter)
      if(Object.hasOwn(projects,name)){counts.skipped++;continue}
      projects[name]=item
      counts[kind]++
    }
    if(counts[kind])writes.push({key,original,value:JSON.stringify(projects)})
  }
  return {counts,apply(){
    // Do not replace changes made in another tab during confirmation.
    for(const {key,original} of writes)
      if(localStorage.getItem(key)!==original)throw Error('changed')
    const done=[]
    try{
      for(const row of writes){
        localStorage.setItem(row.key,row.value)
        done.push(row)
      }
    }catch(error){
      // A quota error on the second collection should also undo the first.
      for(const {key,original} of done){
        if(original===null)localStorage.removeItem(key)
        else localStorage.setItem(key,original)
      }
      throw error
    }
  }}
}
