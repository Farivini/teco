import * as THREE from 'three';
export function createSpectatorLabels() {
  const root = document.createElement('div'); root.id = 'spectator-names'; root.setAttribute('aria-hidden', 'true'); document.body.append(root);
  const labels: HTMLElement[] = [], at = new THREE.Vector3();
  return (active: boolean, names: string[], balls: {mesh: THREE.Mesh}[], camera: THREE.Camera, canvas: HTMLCanvasElement) => {
    while (labels.length < names.length) { const e = document.createElement('span'); root.append(e); labels.push(e); }
    labels.forEach((e,i) => {
      const mesh=balls[i]?.mesh; e.hidden = !active || i >= names.length || !mesh?.visible; if(e.hidden)return;
      e.textContent=names[i]; at.copy(mesh.position).y+=mesh.scale.y+3; at.project(camera);
      e.hidden = at.z < -1 || at.z > 1 || Math.abs(at.x)>1 || Math.abs(at.y)>1;
      e.style.transform=`translate(${(at.x+1)*canvas.clientWidth/2}px,${(1-at.y)*canvas.clientHeight/2}px) translate(-50%,-100%)`;
    });
  };
}
