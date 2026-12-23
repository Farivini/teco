import * as THREE from 'three';

export type Point = [number, number, number];
export type Form = {
  center: THREE.Vector3; axes: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  radii: Point; blend: number; digit: number; extent: THREE.Vector3;
};
const v = (p: Point) => new THREE.Vector3(...p);

export function ellipsoid(center: Point, radii: Point, blend: number, digit = 0, axis?: THREE.Vector3, normal?: THREE.Vector3): Form {
  const a = axis?.clone().normalize() ?? new THREE.Vector3(1, 0, 0);
  const b = normal?.clone().addScaledVector(a, -normal.dot(a)).normalize() ?? new THREE.Vector3(0, 1, 0);
  const c = new THREE.Vector3().crossVectors(a, b).normalize();
  const axes: Form['axes'] = [a, b, c];
  const extent = new THREE.Vector3(...([0, 1, 2].map(i =>
    Math.sqrt(axes.reduce((sum, ax, j) => sum + (ax.getComponent(i) * radii[j]) ** 2, 0))
  ) as Point));
  return { center: v(center), axes, radii, blend, digit, extent };
}

/** Rounded, anisotropic phalanx whose long axis follows the bones. */
export function segment(a: Point, b: Point, w: number, depth: number, blend: number, digit: number, normal = new THREE.Vector3(0, 0, 1)) {
  const start = v(a), end = v(b), direction = end.clone().sub(start);
  return ellipsoid(start.clone().lerp(end, .5).toArray() as Point,
    [direction.length() * .5 + w * .60, depth, w], blend, digit, direction, normal);
}

function distance(form: Form, x: number, y: number, z: number) {
  const dx = x - form.center.x, dy = y - form.center.y, dz = z - form.center.z;
  let k0 = 0, k1 = 0;
  for (let i = 0; i < 3; i++) {
    const a = form.axes[i], r = form.radii[i];
    const m = (dx * a.x + dy * a.y + dz * a.z) / r;
    k0 += m * m; k1 += m * m / (r * r);
  }
  return k1 < 1e-12 ? -Math.min(...form.radii) : Math.sqrt(k0) * (Math.sqrt(k0) - 1) / Math.sqrt(k1);
}
const union = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * .25;
};
export function evaluate(forms: Form[], p: THREE.Vector3) {
  let d = 100;
  for (const f of forms) d = union(d, distance(f, p.x, p.y, p.z), f.blend);
  return d;
}

/** Sample a union of forms, and extract a single continuous surface. Positions are in cm. */
export function surface(forms: Form[], step = .155) {
  const min = new THREE.Vector3(Infinity, Infinity, Infinity), max = min.clone().negate();
  for (const f of forms) {
    min.min(f.center.clone().sub(f.extent).addScalar(-.45));
    max.max(f.center.clone().add(f.extent).addScalar(.45));
  }
  const [nx, ny, nz] = max.clone().sub(min).divideScalar(step).ceil().addScalar(1).toArray();
  const plane = nx * ny, grid = new Float32Array(plane * nz).fill(10);
  for (const f of forms) {
    const lo = f.center.clone().sub(f.extent).addScalar(-.55).sub(min).divideScalar(step).floor().max(new THREE.Vector3());
    const hi = f.center.clone().add(f.extent).addScalar(.55).sub(min).divideScalar(step).ceil().min(new THREE.Vector3(nx - 1, ny - 1, nz - 1));
    for (let k = lo.z; k <= hi.z; k++) for (let j = lo.y; j <= hi.y; j++) for (let i = lo.x; i <= hi.x; i++) {
      const idx = k * plane + j * nx + i;
      grid[idx] = union(grid[idx], distance(f, min.x + i * step, min.y + j * step, min.z + k * step), f.blend);
    }
  }
  const positions: number[] = [], normals: number[] = [], faces: number[] = [];
  const edges = new Map<number, number>();
  const offsets = [0, 1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1];
  const tets = [[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
  function vertex(a: number, b: number) {
    const id = Math.min(a,b) * grid.length + Math.max(a,b);
    const found = edges.get(id); if (found !== undefined) return found;
    const u = grid[a] / (grid[a] - grid[b]);
    const t = (a: number, b: number) => a + (b - a) * u;
    const idx = positions.length / 3;
    positions.push(min.x + step * t(a % nx, b % nx), min.y + step * t(Math.floor(a/nx)%ny, Math.floor(b/nx)%ny), min.z + step * t(Math.floor(a/plane), Math.floor(b/plane)));
    const dx = t(grid[a+1]-grid[a-1],grid[b+1]-grid[b-1]), dy = t(grid[a+nx]-grid[a-nx],grid[b+nx]-grid[b-nx]), dz = t(grid[a+plane]-grid[a-plane],grid[b+plane]-grid[b-plane]);
    const l = Math.hypot(dx,dy,dz) || 1;
    normals.push(dx/l,dy/l,dz/l); edges.set(id,idx);
    return idx;
  }
  function tri(a: number,b: number,c: number) {
    const ax=positions[3*b]-positions[3*a],ay=positions[3*b+1]-positions[3*a+1],az=positions[3*b+2]-positions[3*a+2];
    const bx=positions[3*c]-positions[3*a],by=positions[3*c+1]-positions[3*a+1],bz=positions[3*c+2]-positions[3*a+2];
    const dot=(ay*bz-az*by)*normals[3*a]+(az*bx-ax*bz)*normals[3*a+1]+(ax*by-ay*bx)*normals[3*a+2];
    if(dot>0)faces.push(a,b,c);else faces.push(a,c,b);
  }
  for(let k=1;k<nz-2;k++)for(let j=1;j<ny-2;j++)for(let i=1;i<nx-2;i++){
    const base=k*plane+j*nx+i;
    let mask=0; for(let c=0;c<8;c++)if(grid[base+offsets[c]]<0)mask|=1<<c;
    if(mask===0||mask===255)continue;
    for(const tet of tets){
      const inside:number[]=[],outside:number[]=[];
      for(const c of tet){const q=base+offsets[c];(grid[q]<0?inside:outside).push(q);}
      if(inside.length===1||outside.length===1){
        const a=inside.length===1?inside:outside,b=inside.length===1?outside:inside;
        tri(vertex(a[0],b[0]),vertex(a[0],b[1]),vertex(a[0],b[2]));
      }else if(inside.length===2){
        const a=vertex(inside[0],outside[0]),b=vertex(inside[0],outside[1]),c=vertex(inside[1],outside[0]),d=vertex(inside[1],outside[1]);
        tri(a,b,c);tri(c,b,d);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setIndex(faces); geometry.computeBoundingSphere();
  return geometry;
}
