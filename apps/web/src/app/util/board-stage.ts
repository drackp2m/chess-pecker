import { BOARD_TINT, BoardMaterial } from '@app/definition/board-material.constant';
import { BOARD_VERTEX_SHADER } from '@app/definition/shader/board.shader';
import { crackUniform } from '@app/util/board-crack';
import { knotUniform, knotsOf } from '@app/util/board-knot';
import { BoardMarks, PaintRect, markUniform } from '@app/util/board-mark';
import { ringUniform, ringsOf } from '@app/util/board-ring';
import { boardShaderOf } from '@app/util/board-shader';
import { TextureWindow } from '@app/util/board-texture';
import { SceneColors, hueUniforms, tintUniform } from '@app/util/board-tint';

export interface BoardScene {
	readonly material: BoardMaterial;
	readonly colors: SceneColors;
	readonly marks: BoardMarks;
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

	paint(
		scene: BoardScene,
		rects: readonly PaintRect[],
	): HTMLCanvasElement | OffscreenCanvas | undefined {
		const { gl } = this;
		const program = this.programOf(scene.material);

		if (undefined === program) {
			return undefined;
		}

		this.resize(scene);
		gl.useProgram(program);
		this.describe(program, scene);
		gl.enable(gl.SCISSOR_TEST);

		for (const { x, y, width, height } of rects) {
			gl.scissor(x, scene.height - y - height, width, height);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		}

		return gl.isContextLost() ? undefined : gl.canvas;
	}

	static create(): BoardStage | undefined {
		const gl = document.createElement('canvas').getContext('webgl2', {
			antialias: false,
			depth: false,
		});

		return null === gl ? undefined : new BoardStage(gl);
	}

	private resize({ width, height }: BoardScene): void {
		const { gl } = this;

		if (width !== gl.canvas.width || height !== gl.canvas.height) {
			gl.canvas.width = width;
			gl.canvas.height = height;
		}

		gl.viewport(0, 0, width, height);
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
		gl.uniform2f(at('uLift'), light.lift ?? 0, dark.lift ?? 0);
		gl.uniform2fv(at('uCracks'), crackUniform(scene.colors[0]));
		gl.uniform3fv(at('uHues'), hueUniforms(scene.colors));
		gl.uniform1iv(at('uMarks'), markUniform(scene.marks));
		gl.uniform3fv(at('uLightTint'), tintUniform(BOARD_TINT.light));
		gl.uniform3fv(at('uDarkTint'), tintUniform(BOARD_TINT.dark));
		gl.uniform2f(at('uLightShadows'), ...light.texture.shadows);
		gl.uniform2f(at('uDarkShadows'), ...dark.texture.shadows);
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
