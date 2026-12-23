import * as THREE from 'three';

const materials=new Map();
function sharedMaterial(side){
  if(!materials.has(side)) materials.set(side,new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,side}));
  return materials.get(side);
}

// Bake every plain-coloured static mesh under root into one mesh per side/shadow setting.
// Meshes using a material in `keep`, or anything but an opaque standard material, stay as they are.
export function mergeStatic(root,keep=[]){
  root.updateMatrixWorld(true);
  const inverse=root.matrixWorld.clone().invert(),matrix=new THREE.Matrix4();
  const buckets=new Map(),merged=[];
  root.traverse(mesh=>{
    if(!mesh.isMesh||keep.includes(mesh.material)||!mesh.material.isMeshStandardMaterial||mesh.material.transparent) return;
    const {material,castShadow,receiveShadow}=mesh;
    const key=[material.side,castShadow,receiveShadow].join();
    if(!buckets.has(key)) buckets.set(key,{side:material.side,castShadow,receiveShadow,parts:[],count:0});
    const bucket=buckets.get(key);
    const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
    geometry.applyMatrix4(matrix.multiplyMatrices(inverse,mesh.matrixWorld));
    bucket.parts.push({geometry,color:material.color,tinted:material.vertexColors});
    bucket.count+=geometry.attributes.position.count;
    merged.push(mesh);
  });
  for(const {side,castShadow,receiveShadow,parts,count} of buckets.values()){
    const position=new Float32Array(count*3),normal=new Float32Array(count*3),color=new Float32Array(count*3);
    let offset=0;
    for(const part of parts){
      const {attributes}=part.geometry,vertices=attributes.position.count;
      position.set(attributes.position.array,offset);
      normal.set(attributes.normal.array,offset);
      for(let i=0;i<vertices;i++){
        const tint=part.tinted&&attributes.color;
        color[offset+i*3]=part.color.r*(tint?tint.getX(i):1);
        color[offset+i*3+1]=part.color.g*(tint?tint.getY(i):1);
        color[offset+i*3+2]=part.color.b*(tint?tint.getZ(i):1);
      }
      offset+=vertices*3;
      part.geometry.dispose();
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(position,3));
    geometry.setAttribute('normal',new THREE.BufferAttribute(normal,3));
    geometry.setAttribute('color',new THREE.BufferAttribute(color,3));
    const mesh=new THREE.Mesh(geometry,sharedMaterial(side));
    mesh.castShadow=castShadow;
    mesh.receiveShadow=receiveShadow;
    root.add(mesh);
  }
  for(const mesh of merged){
    let node=mesh;
    // Drop the source mesh, then any group it leaves empty.
    while(node!==root&&node.children.length===0){
      const {parent}=node;
      parent.remove(node);
      node=parent;
    }
  }
  return root;
}
