import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import vertexShader from './Shader/vertex.vert';
import fragmentShader from './Shader/fragment.frag';
import gpgpuParticlesShader from './Shader/gpgpu/particles.frag';
import { DRACOLoader, GLTFLoader, GPUComputationRenderer } from 'three/examples/jsm/Addons.js';
import GUI from 'lil-gui';
import gsap from 'gsap';
import { glsl } from 'three/tsl';




const gui = new GUI();
const gltfLoader = new GLTFLoader();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('../static/draco/')
gltfLoader.setDRACOLoader(dracoLoader)


const canvas = document.querySelector('.webgl');

const scene = new THREE.Scene();



const sizes ={
  width: window.innerWidth,
  height: window.innerHeight,
  pixelRatio : Math.min(window.devicePixelRatio, 2)
}
sizes.resolution = new THREE.Vector2(sizes.width * sizes.pixelRatio, sizes.height * sizes.pixelRatio);

window.addEventListener('resize',()=>{
  sizes.width = window.innerWidth;
  sizes.height = window.innerHeight;
  sizes.pixelRatio = Math.min(window.devicePixelRatio, 2);


  //particle size
  if(particles){
  particles.material.uniforms.uResolution.value.set(sizes.width * sizes.pixelRatio, sizes.height * sizes.pixelRatio)
  }
  camera.aspect = sizes.width / sizes.height;
  camera.updateProjectionMatrix();

  renderer.setSize(sizes.width, sizes.height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
})

const camera = new THREE.PerspectiveCamera(75, sizes.width / sizes.height, 0.1, 100);
camera.position.x = 7
camera.position.y = 2;
camera.position.z = 8;
scene.add(camera);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;

const renderer = new THREE.WebGLRenderer({
  canvas: canvas
})

renderer.setSize(sizes.width, sizes.height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

//model for cursor
// const displacement = {}

//  gltfLoader.load('../static/model.glb',(gltf)=>{
//   displacement.ship = gltf.scene;
//   displacement.ship.traverse((child)=>{
//     if(child.isMesh){
//       child.material.transparent = true;
//       child.material.opacity = 0.0;

//     }
//   })
//   displacement.ship.scale.set(1.5,1.5,1.5);
//   scene.add(displacement.ship);
// })
// //raycaster
// displacement.rayCaster = new THREE.Raycaster()
// displacement.screenCursor = new THREE.Vector2(9999,9999);

// window.addEventListener('pointermove',(event)=>{
//   displacement.screenCursor.x = (event.clientX/sizes.width) * 2 - 1
//   displacement.screenCursor.y = -(event.clientY/sizes.width) * 2 + 1
// })



//model
const gltf = await gltfLoader.loadAsync('../static/model.glb')
//base geometry
const baseGeometry = {}
baseGeometry.instance = gltf.scene.children[0].geometry;
baseGeometry.count = baseGeometry.instance.attributes.position.count

//gpgpu
const gpgpu = {}
gpgpu.size = Math.ceil(Math.sqrt(baseGeometry.count))
gpgpu.computation = new GPUComputationRenderer(gpgpu.size,gpgpu.size,renderer)
//base particles
const baseParticlesTexture = gpgpu.computation.createTexture()
for(let i =0; i< baseGeometry.count;i++){
  const i3 = i*3;
  const i4 = i*4;

  baseParticlesTexture.image.data[i4 + 0] = baseGeometry.instance.attributes.position.array[i3 + 0]
  baseParticlesTexture.image.data[i4 + 1] = baseGeometry.instance.attributes.position.array[i3 + 1]
  baseParticlesTexture.image.data[i4 + 2] = baseGeometry.instance.attributes.position.array[i3 + 2]
  baseParticlesTexture.image.data[i4 + 3] = Math.random()
}
//particles variable
gpgpu.particlesVariable = gpgpu.computation.addVariable('uParticles',gpgpuParticlesShader,baseParticlesTexture)
gpgpu.computation.setVariableDependencies(gpgpu.particlesVariable,[ gpgpu.particlesVariable ])
//uniforms
gpgpu.particlesVariable.material.uniforms.uTime = new THREE.Uniform(0)
gpgpu.particlesVariable.material.uniforms.uDeltaTime = new THREE.Uniform(0)
gpgpu.particlesVariable.material.uniforms.uBase = new THREE.Uniform(baseParticlesTexture)
gpgpu.particlesVariable.material.uniforms.uFlowFieldInfluence = new THREE.Uniform(0.5)
gpgpu.particlesVariable.material.uniforms.uFlowFieldStrength = new THREE.Uniform(2)
gpgpu.particlesVariable.material.uniforms.uFlowFieldFrequency = new THREE.Uniform(0.5)
gpgpu.particlesVariable.material.uniforms.uFlowFieldChunkSize = new THREE.Uniform(0.2)
// gpgpu.particlesVariable.material.uniforms.uMouse = new THREE.Uniform(new THREE.Vector2(displacement.screenCursor.x,displacement.screenCursor.y))
gpgpu.computation.init()

//debug
gpgpu.debug = new THREE.Mesh(
  new THREE.PlaneGeometry(3,3),
  new THREE.MeshBasicMaterial({
    map: gpgpu.computation.getCurrentRenderTarget(gpgpu.particlesVariable).texture
  })
)
gpgpu.debug.visible = true
gpgpu.debug.position.x = 3
scene.add(gpgpu.debug)


//particles
const particles = {}
//geometry
const particlesUvArray = new Float32Array(baseGeometry.count * 2)
const sizesArray = new Float32Array(baseGeometry.count)
for(let y = 0; y<gpgpu.size; y++)
{
  for(let x = 0; x<gpgpu.size; x++)
  {
    const i = (y * gpgpu.size) + x
    const i2 = i *2
    
    //particles UV
    const uvX = (x + 0.5)/gpgpu.size
    const uvY = (y + 0.5)/gpgpu.size

    particlesUvArray[i2 + 0] = uvX
    particlesUvArray[i2 + 1] = uvY

    //sizes array
    sizesArray[i] = Math.random()
  }
}
particles.geometry = new THREE.BufferGeometry()
particles.geometry.setDrawRange(0,baseGeometry.count)
particles.geometry.setAttribute('aParticlesUv',new THREE.BufferAttribute(particlesUvArray,2))
particles.geometry.setAttribute('aColor',baseGeometry.instance.attributes.color)
particles.geometry.setAttribute('aSize',new THREE.BufferAttribute(sizesArray,1))
particles.material = new THREE.ShaderMaterial({
  vertexShader:vertexShader,
  fragmentShader:fragmentShader,
  uniforms:{
    uSize: new THREE.Uniform(0.04),
    uResolution : new THREE.Uniform(sizes.resolution),
    uParticlesTexture : new THREE.Uniform(),
    uProgress : new THREE.Uniform(0),
    uTime: new THREE.Uniform(0)

  },
  // blending: THREE.AdditiveBlending,
  // depthWrite:false
})
particles.points = new THREE.Points(particles.geometry,particles.material);
scene.add(particles.points);

//tweaks
gui.add(particles.material.uniforms.uSize,'value',0,1,0.01).name('uSize')
gui.add(gpgpu.particlesVariable.material.uniforms.uFlowFieldInfluence,'value',0,1,0.001).name('uFlowFieldInfluence')
gui.add(gpgpu.particlesVariable.material.uniforms.uFlowFieldStrength,'value',0,10,0.001).name('uFlowFieldStrength')
gui.add(gpgpu.particlesVariable.material.uniforms.uFlowFieldFrequency,'value',0,1,0.001).name('uFlowFieldFrequency')
gui.add(gpgpu.particlesVariable.material.uniforms.uFlowFieldChunkSize,'value',0,5,0.001).name('uFlowFieldChunkSize')

const clock = new THREE.Clock();
let previousTime = 0

function tick(){
  const elapsedTime = clock.getElapsedTime();
  const deltaTime = elapsedTime - previousTime;
  previousTime = elapsedTime;
  controls.update();

  //raycaster
  // displacement.rayCaster.setFromCamera(displacement.screenCursor,camera);
  // const intersections = displacement.rayCaster.intersectObject(displacement.ship);
  // console.log(intersections)
  //gpgpu update
  gpgpu.particlesVariable.material.uniforms.uTime.value = elapsedTime
  gpgpu.particlesVariable.material.uniforms.uDeltaTime.value = deltaTime
  // gpgpu.particlesVariable.material.uniforms.uMouse.value.x = intersections 
  gpgpu.computation.compute();
  particles.material.uniforms.uParticlesTexture.value = gpgpu.computation.getCurrentRenderTarget(gpgpu.particlesVariable).texture


  renderer.render(scene, camera);
  window.requestAnimationFrame(tick);
}
tick();