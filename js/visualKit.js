import * as T from 'three'
export {T}
export const {sin,cos,PI}=Math
export const ease=(x,a,b)=>T.MathUtils.smoothstep(x,a,b)
export function kit(){
 const root=new T.Group(), mat=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,roughness:.83})
 const box=new T.BoxGeometry(), orb=new T.IcosahedronGeometry(), rod=new T.CylinderGeometry(1,1,1,8)
 let v=[],c=[]
 function tri(color,...points){
  const rgb=new T.Color(color)
  for(const p of points){v.push(...p);c.push(rgb.r,rgb.g,rgb.b)}
 }
 function add(g,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
  const m=new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),new T.Vector3(w,h,d))
  const p=new T.Vector3(),a=g.attributes.position,rgb=new T.Color(color)
  for(let i=0;i<(g.index?.count??a.count);i++){
   p.fromBufferAttribute(a,g.index?g.index.getX(i):i).applyMatrix4(m)
   v.push(p.x,p.y,p.z);c.push(rgb.r,rgb.g,rgb.b)
  }
 }
 function bake(parent=root,material=mat){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  const mesh=new T.Mesh(g,material)
  mesh.frustumCulled=false
  parent.add(mesh);v=[];c=[]
  return mesh
 }
 function loft(rows,n,color){
  let prev
  for(const [z,w,h,y] of rows){
   const ring=Array.from({length:n},(_,i)=>[w*cos(i*2*PI/n),y+h*sin(i*2*PI/n),z])
   if(prev)ring.forEach((p,i)=>{
    const j=(i+1)%n,col=color(sin((i+.5)*2*PI/n),z,i)
    tri(col,prev[i],prev[j],p,p,prev[j],ring[j])
   })
   prev=ring
  }
 }
 function dispose(){
  const assets=new Set([box,orb,rod,mat])
  root.traverse(o=>{if(o.isMesh){if(o.isInstancedMesh)o.dispose();assets.add(o.geometry);assets.add(o.material)}})
  assets.forEach(a=>a.dispose());root.clear()
 }
 return {root,mat,tri,bake,loft,dispose,B:(...a)=>add(box,...a),O:(...a)=>add(orb,...a),R:(...a)=>add(rod,...a)}
}
export function deform(mesh){
 const pos=mesh.geometry.attributes.position,base=pos.array.slice()
 return fn=>{
  for(let i=0;i<base.length;i+=3)fn(pos,i/3,base[i],base[i+1],base[i+2])
  pos.needsUpdate=true
 }
}
// One batch per primitive. Ribbons share vertices along the waterline.
export function water(root,foamHeight=0){
 const mat=new T.MeshBasicMaterial({side:T.DoubleSide}),pose=new T.Object3D(),color=new T.Color()
 function batch(g,n){
  const mesh=new T.InstancedMesh(g,mat,n)
  mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(mesh)
  function put(rgb,x,y,z,w,h,d,rx=0,ry=0,rz=0){
   pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(rx,ry,rz,'YXZ')
   pose.updateMatrix()
   mesh.setMatrixAt(mesh.count,pose.matrix)
   mesh.setColorAt(mesh.count++,color.set(rgb))
  }
  put.reset=()=>{mesh.count=0;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true}
  put.reset()
  return put
 }
 const drop=batch(new T.IcosahedronGeometry(),128),chip=batch(new T.BoxGeometry(),32)
 const sheet=new T.BufferGeometry()
 sheet.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,-.44,.6,.36,.48,.55,.28,-.3,.81,.68,.12,1,1,.34,.72,.59],3))
 sheet.setIndex([0,1,2,1,3,2,2,3,4,4,3,5,5,3,6])
 const splash=batch(sheet,64)
 const g=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(3600),3)
 g.setAttribute('position',pos.setUsage(T.DynamicDrawUsage))
 const foam=new T.Mesh(g,new T.MeshBasicMaterial({color:0xeeffff,transparent:true,side:T.DoubleSide,depthWrite:false}))
 foam.position.y=foamHeight;foam.material.forceSinglePass=true;foam.frustumCulled=false;foam.renderOrder=2;root.add(foam)
 let count
 function strip(n,point){
  let a=point(0,-1),b=point(0,1)
  for(let i=1;i<=n;i++){
   const c=point(i/n,-1),d=point(i/n,1)
   pos.setXYZ(count++,...a);pos.setXYZ(count++,...b);pos.setXYZ(count++,...c)
   pos.setXYZ(count++,...c);pos.setXYZ(count++,...b);pos.setXYZ(count++,...d)
   a=c;b=d
  }
  g.setDrawRange(0,count)
 }
 function reset(alpha=1){
  drop.reset();chip.reset();splash.reset()
  count=0;g.setDrawRange(0,0);pos.needsUpdate=true;foam.material.opacity=alpha
 }
 return {reset,drop,chip,splash,strip}
}
