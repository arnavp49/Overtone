const vertexShader = `#version 300 es
  in vec3 a_projected;
  in vec3 a_surface;
  uniform vec2 u_viewport;
  out vec3 v_surface;

  void main() {
    float depth = a_projected.z;
    vec2 clip = a_projected.xy / u_viewport * vec2(2.0, -2.0) + vec2(-1.0, 1.0);
    const float near = 0.5;
    const float far = 16.0;
    float z = (far + near) * depth / (far - near) - 2.0 * far * near / (far - near);
    gl_Position = vec4(clip * depth, z, depth);
    v_surface = a_surface;
  }
`;

const fragmentShader = `#version 300 es
  precision mediump float;
  in vec3 v_surface;
  uniform bool u_edges;
  out vec4 color;

  void main() {
    if (u_edges) {
      color = vec4(0.05, 0.05, 0.05, 0.30);
      return;
    }
    float h = clamp(v_surface.x, 0.0, 1.0);
    vec3 cBase   = vec3(0.0, 0.25, 0.0);
    vec3 cGreen  = vec3(0.0, 1.0, 0.0);
    vec3 cYellow = vec3(1.0, 1.0, 0.0);
    vec3 cOrange = vec3(1.0, 0.48, 0.0);
    vec3 cRed    = vec3(1.0, 0.0, 0.0);
    vec3 col;
    if (h < 0.22) {
      col = mix(cBase, cGreen, h / 0.22);
    } else if (h < 0.45) {
      col = mix(cGreen, cYellow, (h - 0.22) / 0.23);
    } else if (h < 0.65) {
      col = mix(cYellow, cOrange, (h - 0.45) / 0.20);
    } else if (h < 0.85) {
      col = mix(cOrange, cRed, (h - 0.65) / 0.20);
    } else {
      col = cRed;
    }
    float depthFade = 1.0 - v_surface.y * 0.14;
    float shade = 0.90 + 0.10 * v_surface.z;
    color = vec4(col * depthFade * shade, 1.0);
  }
`;

// Build the static topology once. Only vertex positions and colors change as audio arrives.
function createIndices(columns, rows) {
  const faces = [];
  const edges = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const a = row * columns + column;
      if (column < columns - 1) edges.push(a, a + 1);
      if (row < rows - 1) edges.push(a, a + columns);
      if (row < rows - 1 && column < columns - 1) {
        const b = a + 1, c = a + columns, d = c + 1;
        faces.push(a, b, c, d, c, b);
        edges.push(b, c);
      }
    }
  }
  return {faces: new Uint16Array(faces), edges: new Uint16Array(edges)};
}

export function createWaterfallSurface(canvas, columns, rows) {
  const gl = canvas.getContext('webgl2', {alpha: true, antialias: true});
  if (!gl) return null;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  function makeIndexBuffer(data) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  }

  const program = gl.createProgram();
  const vertex = compile(gl.VERTEX_SHADER, vertexShader);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentShader);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));

  const viewport = gl.getUniformLocation(program, 'u_viewport');
  const isEdges = gl.getUniformLocation(program, 'u_edges');
  const vertices = gl.createBuffer();
  const {faces, edges} = createIndices(columns, rows);
  const facesBuffer = makeIndexBuffer(faces);
  const edgesBuffer = makeIndexBuffer(edges);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, columns * rows * 24, gl.DYNAMIC_DRAW);
  for (const [name, offset] of [['a_projected', 0], ['a_surface', 12]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 24, offset);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  return {
    draw(data, width, height, pixelWidth, pixelHeight) {
      if (gl.isContextLost()) return false;
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      gl.viewport(0, 0, pixelWidth, pixelHeight);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(viewport, width, height);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);

      gl.uniform1i(isEdges, 0);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1, 1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, facesBuffer);
      gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL);

      gl.uniform1i(isEdges, 1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, edgesBuffer);
      gl.drawElements(gl.LINES, edges.length, gl.UNSIGNED_SHORT, 0);
      return true;
    }
  };
}
