import * as THREE from 'three';
/** Nome em cima de cada jogadeira. Não recebe toque; dois que se encostam sobem um sobre o outro. `skip` é quem não leva etiqueta (eu, na minha vez). */
export function createSpectatorLabels() {
  const root = document.createElement('div'); root.id = 'spectator-names'; root.setAttribute('aria-hidden', 'true'); document.getElementById('view')!.after(root); // atrás dos botões
  const labels: HTMLElement[] = [], at = new THREE.Vector3(), H = 22;
  return (active: boolean, names: string[], now: number, skip: number, balls: { mesh: THREE.Mesh }[], camera: THREE.Camera, canvas: HTMLCanvasElement) => {
    while (labels.length < names.length) { const e = document.createElement('span'); e.dataset.player = String(labels.length); root.append(e); labels.push(e); }
    const shown: { e: HTMLElement; x: number; y: number; w: number }[] = [];
    labels.forEach((e, i) => {
      const mesh = balls[i]?.mesh; e.hidden = !active || i >= names.length || i === skip || !mesh?.visible; if (e.hidden) return;
      if (e.textContent !== names[i]) e.textContent = names[i]; e.classList.toggle('now', i === now);
      at.copy(mesh.position).y += mesh.scale.y * 1.4; at.project(camera); e.hidden = at.z < -1 || at.z > 1 || Math.abs(at.x) > 1 || Math.abs(at.y) > 1; if (e.hidden) return;
      shown.push({ e, x: (at.x + 1) * canvas.clientWidth / 2, y: (1 - at.y) * canvas.clientHeight / 2 - 4, w: Math.min(110, 14 + [...names[i]].length * 7.5) });
    });
    shown.sort((a, b) => b.y - a.y); shown.forEach((s, i) => {
      s.x = Math.max(s.w / 2 + 4, Math.min(canvas.clientWidth - s.w / 2 - 4, s.x));
      for (let k = 0; k < i; k++) { const o = shown[k]; if (Math.abs(o.x - s.x) < (o.w + s.w) / 2 && Math.abs(o.y - s.y) < H) { s.y = o.y - H; k = -1; } }
      s.e.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-100%)`;
    });
  };
}
