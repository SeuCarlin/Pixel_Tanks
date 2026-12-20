// Local schematic only: never issue a second fire command or replay hidden projectiles.
export function playTacticalReplay(snapshot, canvas) {
  if (!snapshot) return;
  const { ground, tanks, shots } = snapshot;
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  let top = Infinity, bottom = -Infinity, longest = 1;
  const include = y => { top = Math.min(top, y); bottom = Math.max(bottom, y); };
  for (const y of ground) include(y);
  for (const tank of tanks) include(tank.y);
  for (const {path} of shots) {
    longest = Math.max(longest, path.length - 1);
    for (const point of path) include(point.y);
  }
  const X = x => 12 + x / ground.length * (width - 24);
  const Y = y => 22 + (y - top) / Math.max(1, bottom - top) * (height - 44);
  const start = performance.now();
  canvas.hidden = false;
  cancelAnimationFrame(canvas.replayFrame);
  function draw(now) {
    if (canvas.hidden) return;
    const elapsed = Math.max(0, now - start);
    ctx.fillStyle = '#081421';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#203b52';
    for (let x = 12; x < width; x += 18) for (let y = 12; y < height; y += 18) ctx.fillRect(x,y,2,2);
    ctx.beginPath();
    ctx.moveTo(0,height);
    const step = Math.max(1, Math.floor(ground.length / width));
    for (let i = 0; i < ground.length; i += step) ctx.lineTo(X(i),Y(ground[i]));
    ctx.lineTo(width,height);
    ctx.fillStyle = '#284860';
    ctx.fill();
    for (const tank of tanks) {
      ctx.fillStyle = tank.color;
      ctx.fillRect(X(tank.x)-8,Y(tank.y)-4,16,7);
      ctx.fillRect(X(tank.x)-4,Y(tank.y)-8,8,5);
    }
    for (const {path,impact} of shots) {
      const index = Math.min(path.length-1, Math.floor(longest * elapsed / 2000));
      ctx.beginPath();
      for (let i = 0; i <= index; i++) ctx.lineTo(X(path[i].x),Y(path[i].y));
      ctx.strokeStyle = '#caff31';
      ctx.lineWidth = 2;
      ctx.stroke();
      const x = X(path[index].x), y = Y(path[index].y);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x-3,y-3,6,6);
      if (impact && index === path.length-1) {
        ctx.beginPath();
        ctx.arc(x,y,Math.min(18,4+(elapsed-2000*index/longest)/20),0,Math.PI*2);
        ctx.strokeStyle = '#ff814c';
        ctx.stroke();
      }
    }
    if (elapsed < 2350) canvas.replayFrame = requestAnimationFrame(draw);
  }
  draw(matchMedia('(prefers-reduced-motion: reduce)').matches ? start + 2400 : start);
}
