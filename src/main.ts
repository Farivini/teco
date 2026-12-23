import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';

const graphics = document.querySelector<HTMLElement>('#graphics')!;
const physics = document.querySelector<HTMLElement>('#physics')!;
const status = document.querySelector<HTMLElement>('#status')!;
const canvas = document.querySelector<HTMLCanvasElement>('#view')!;

// V0: smoke test of WebGL and WASM only. No gameplay mechanics.
async function checkPhysics() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  try {
    world.timestep = 1 / 240;
    world.createCollider(RAPIER.ColliderDesc.cuboid(2, .05, 2).setTranslation(0, -.05, 0));
    const ball = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, .8, 0).setCcdEnabled(true));
    world.createCollider(RAPIER.ColliderDesc.ball(.1), ball);
    for (let i = 0; i < 480; i++) world.step();
    const height = ball.translation().y;
    if (!Number.isFinite(height) || Math.abs(height - .1) > .02) throw new Error('Unexpected resting height');
    physics.textContent = 'OK';
    return height;
  } finally { world.free(); }
}

function checkGraphics(height: number) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#302d24');
  const camera = new THREE.PerspectiveCamera(40, 1, .01, 100);
  camera.position.set(.45, .3, .85); camera.lookAt(0, .08, 0);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.1, 32, 24), new THREE.MeshStandardMaterial({ color: '#24c3b8', roughness: .12, metalness: .2 }));
  ball.position.y = height;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshStandardMaterial({ color: '#985b35', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  const sunlight = new THREE.DirectionalLight('#fff0ce', 3);
  sunlight.position.set(-1, 2, 1);
  scene.add(ball, ground, sunlight, new THREE.HemisphereLight('#d6eaff', '#8c5b39', 2));
  function render() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  render();
  window.addEventListener('resize', render);
  graphics.textContent = 'OK';
}

async function start() {
  try {
    checkGraphics(await checkPhysics());
    status.textContent = 'Ambiente pronto';
    status.dataset.result = 'ok';
  } catch (error) {
    if (physics.textContent !== 'OK') physics.textContent = 'Falhou';
    else graphics.textContent = 'Falhou';
    status.textContent = 'Falha de inicialização. Consulte o console.';
    status.dataset.result = 'error';
    console.error(error);
  }
}
void start();
