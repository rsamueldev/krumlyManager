import { TokenServicePort } from '../../domain/ports/token-service.port';
import { UserRepositoryPort } from '../../domain/ports/user-repository.port';
import { LoginResult } from './login-usuario.use-case';

export class RefreshTokenUseCase {
  constructor(
    private readonly userRepository: UserRepositoryPort,
    private readonly tokenService: TokenServicePort,
  ) {}

  async execute(refreshToken: string): Promise<LoginResult> {
    if (!refreshToken) {
      throw new Error('Refresh token requerido');
    }

    const payload = await this.tokenService.verifyRefreshToken(refreshToken);
    const usuario = await this.userRepository.findById(payload.sub);

    if (!usuario) {
      throw new Error('Usuario no encontrado');
    }

    if (!usuario.activo) {
      throw new Error('El usuario se encuentra inactivo');
    }

    const newPayload = {
      sub: usuario.id,
      email: usuario.email,
      rol: usuario.rol,
    };

    const [accessToken, newRefreshToken] = await Promise.all([
      this.tokenService.generateToken(newPayload),
      this.tokenService.generateRefreshToken(newPayload),
    ]);

    return {
      accessToken,
      refreshToken: newRefreshToken,
      usuario: {
        id: usuario.id,
        username: usuario.username,
        email: usuario.email,
        rol: usuario.rol,
      },
    };
  }
}
