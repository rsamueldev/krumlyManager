import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtPayload, TokenServicePort } from '../../domain/ports/token-service.port';

@Injectable()
export class NestJwtTokenServiceAdapter implements TokenServicePort {
  constructor(private readonly jwtService: JwtService) {}

  private getRefreshSecret(): string {
    return (
      process.env.JWT_REFRESH_SECRET ||
      `${process.env.JWT_SECRET || 'krumly-secret-key-change-in-prod'}_refresh`
    );
  }

  async generateToken(payload: JwtPayload): Promise<string> {
    return this.jwtService.signAsync({ ...payload, type: 'access' });
  }

  async verifyToken(token: string): Promise<JwtPayload> {
    return this.jwtService.verifyAsync<JwtPayload>(token);
  }

  async generateRefreshToken(payload: JwtPayload): Promise<string> {
    return this.jwtService.signAsync(
      { ...payload, type: 'refresh' },
      {
        secret: this.getRefreshSecret(),
        expiresIn: '30d',
      },
    );
  }

  async verifyRefreshToken(token: string): Promise<JwtPayload> {
    const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
      secret: this.getRefreshSecret(),
    });
    if (payload.type !== 'refresh') {
      throw new Error('Tipo de token inválido');
    }
    return payload;
  }
}
