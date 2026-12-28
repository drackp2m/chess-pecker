import { BoardMaterial } from '@app/definition/board-material.constant';
import { BOARD_VERTEX_SHADER } from '@app/definition/shader/board.shader';
import { knotUniform, knotsOf } from '@app/util/board-knot';
import { ringUniform, ringsOf } from '@app/util/board-ring';
import { boardShaderOf } from '@app/util/board-shader';
import { TextureWindow } from '@app/util/board-texture';
import { tintUniform } from '@app/util/board-tint';

export interface BoardScene {
	readonly material: BoardMaterial;
	readonly squareColor: string;
	readonly windows: readonly TextureWindow[];
	readonly seed: number;
	readonly firstRow: number;
	readonly width: number;
	readonly height: number;
	readonly samples: number;
}

export class BoardStage {
	private readonly programs = new Map<string, WebGLProgram>();

	private constructor(private readonly gl: WebGL2RenderingContext) {}

	paint(scene: BoardScene): HTMLCanvasElement | OffscreenCanvas | undefined {
		const { gl } = this;
		const program = this.programOf(scene.material);

		if (undefined === program) {
			return undefined;
		}

		gl.canvas.width = scene.width;
		gl.canvas.height = scene.height;
		gl.viewport(0, 0, scene.width, scene.height);
		gl.useProgram(program);
		this.describe(program, scene);
		gl.drawArrays(gl.TRIANGLES, 0, 3);

		return gl.isContextLost() ? undefined : gl.canvas;
	}

	static create(): BoardStage | undefined {
		const gl = document.createElement('canvas').getContext('webgl2', {
			antialias: false,
			depth: false,
		});

		return null === gl ? undefined : new BoardStage(gl);
	}

	private describe(program: WebGLProgram, scene: BoardScene): void {
		const { gl } = this;
		const { light, dark } = scene.material;
		const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);

		gl.uniform1ui(at('uSeed'), scene.seed);
		gl.uniform1i(at('uSamples'), scene.samples);
		gl.uniform1f(at('uFirstRow'), scene.firstRow);
		gl.uniform2f(at('uSize'), scene.width, scene.height);
		gl.uniform2f(at('uStrength'), light.strength, dark.strength);
		gl.uniform3fv(at('uLightTint'), tintUniform(scene.squareColor, light.tint));
		gl.uniform3fv(at('uDarkTint'), tintUniform(scene.squareColor, dark.tint));
		gl.uniform4fv(at('uSquares'), squareUniform(scene.windows));
		gl.uniform4fv(at('uKnots'), knotUniform(knotsOf(scene.seed, light.texture.size)));
		gl.uniform4fv(at('uRings'), ringUniform(ringsOf(scene.seed, light.texture.size)));
	}

	private programOf(material: BoardMaterial): WebGLProgram | undefined {
		const key = [material.light.texture.name, material.dark.texture.name].join('|');
		const program = this.programs.get(key) ?? this.link(boardShaderOf(material));

		if (undefined !== program) {
			this.programs.set(key, program);
		}

		return program;
	}

	private link(source: string): WebGLProgram | undefined {
		const { gl } = this;
		const program = gl.createProgram();

		this.attach(program, gl.VERTEX_SHADER, BOARD_VERTEX_SHADER);
		this.attach(program, gl.FRAGMENT_SHADER, source);
		gl.linkProgram(program);

		return true === gl.getProgramParameter(program, gl.LINK_STATUS) ? program : undefined;
	}

	private attach(program: WebGLProgram, type: GLenum, source: string): void {
		const { gl } = this;
		const shader = gl.createShader(type);

		if (null !== shader) {
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			gl.attachShader(program, shader);
			gl.deleteShader(shader);
		}
	}
}

function squareUniform(windows: readonly TextureWindow[]): Float32Array {
	return new Float32Array(
		windows.flatMap(({ x, y, angle }) => {
			const turn = (angle * Math.PI) / 180;

			return [x, y, Math.cos(turn), Math.sin(turn)];
		}),
	);
}
