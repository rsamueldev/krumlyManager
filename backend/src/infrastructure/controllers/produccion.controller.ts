import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { RegistrarLoteUseCase } from '../../application/use-cases/produccion/registrar-lote.use-case';
import { SimularProduccionUseCase } from '../../application/use-cases/produccion/simular-produccion.use-case';
import { ObtenerHistorialLotesUseCase } from '../../application/use-cases/produccion/obtener-historial-lotes.use-case';
import { HornearLoteUseCase } from '../../application/use-cases/produccion/hornear-lote.use-case';
import { SimularHorneadoUseCase } from '../../application/use-cases/produccion/simular-horneado.use-case';
import {
  HornearLotesBatchUseCase,
  RegistrarLotesBatchUseCase,
  SimularHorneadoBatchUseCase,
  SimularProduccionBatchUseCase,
} from '../../application/use-cases/produccion/batch-produccion.use-cases';
import { RolUsuario } from '../../domain/entities/usuario.entity';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';

class RegistrarLoteDto {
  productoId!: string;
  cantidadProducida!: number;
  notas?: string;
}

class HornearLoteDto {
  productoId!: string;
  cantidad!: number;
  notas?: string;
  galletasSeleccionadas?: Array<{ productoId: string; cantidad: number }>;
}

class BatchProduccionDto {
  items!: Array<{ productoId: string; cantidad: number }>;
  notas?: string;
}

@Controller('produccion')
@UseGuards(JwtAuthGuard)
export class ProduccionController {
  constructor(
    private readonly registrarLoteUseCase: RegistrarLoteUseCase,
    private readonly simularProduccionUseCase: SimularProduccionUseCase,
    private readonly obtenerHistorialLotesUseCase: ObtenerHistorialLotesUseCase,
    private readonly hornearLoteUseCase: HornearLoteUseCase,
    private readonly simularHorneadoUseCase: SimularHorneadoUseCase,
    private readonly simularProduccionBatchUseCase: SimularProduccionBatchUseCase,
    private readonly registrarLotesBatchUseCase: RegistrarLotesBatchUseCase,
    private readonly simularHorneadoBatchUseCase: SimularHorneadoBatchUseCase,
    private readonly hornearLotesBatchUseCase: HornearLotesBatchUseCase,
  ) {}

  @Get('simular')
  async simular(
    @Query('productoId') productoId: string,
    @Query('cantidad') cantidadStr: string,
  ) {
    const cantidad = parseInt(cantidadStr, 10) || 1;
    return this.simularProduccionUseCase.execute(productoId, cantidad);
  }

  @Get('simular-horneado')
  async simularHorneado(
    @Query('productoId') productoId: string,
    @Query('cantidad') cantidadStr: string,
  ) {
    const cantidad = parseInt(cantidadStr, 10) || 1;
    return this.simularHorneadoUseCase.execute(productoId, cantidad);
  }

  @Get('lotes')
  async obtenerHistorial(@Query('limit') limitStr?: string) {
    const limit = parseInt(limitStr || '50', 10);
    return this.obtenerHistorialLotesUseCase.execute(limit);
  }

  @Post('lotes')
  @UseGuards(RolesGuard)
  @Roles(RolUsuario.ADMIN, RolUsuario.CAJERO)
  async registrarLote(@Req() req: any, @Body() dto: RegistrarLoteDto) {
    const usuarioId = req.user?.userId || req.user?.id || req.user?.sub;
    return this.registrarLoteUseCase.execute({
      productoId: dto.productoId,
      cantidadProducida: dto.cantidadProducida,
      usuarioId,
      notas: dto.notas,
    });
  }

  @Post('hornear')
  @UseGuards(RolesGuard)
  @Roles(RolUsuario.ADMIN, RolUsuario.CAJERO)
  async hornearLote(@Req() req: any, @Body() dto: HornearLoteDto) {
    const usuarioId = req.user?.userId || req.user?.id || req.user?.sub;
    return this.hornearLoteUseCase.execute({
      productoId: dto.productoId,
      cantidad: dto.cantidad,
      usuarioId,
      notas: dto.notas,
      galletasSeleccionadas: dto.galletasSeleccionadas,
    });
  }

  @Post('simular-batch')
  async simularBatch(@Body() dto: BatchProduccionDto) {
    return this.simularProduccionBatchUseCase.execute(dto.items || []);
  }

  @Post('lotes-batch')
  @UseGuards(RolesGuard)
  @Roles(RolUsuario.ADMIN, RolUsuario.CAJERO)
  async registrarLotesBatch(@Req() req: any, @Body() dto: BatchProduccionDto) {
    const usuarioId = req.user?.userId || req.user?.id || req.user?.sub;
    return this.registrarLotesBatchUseCase.execute({
      items: dto.items || [],
      usuarioId,
      notas: dto.notas,
    });
  }

  @Post('simular-horneado-batch')
  async simularHorneadoBatch(@Body() dto: BatchProduccionDto) {
    return this.simularHorneadoBatchUseCase.execute(dto.items || []);
  }

  @Post('hornear-batch')
  @UseGuards(RolesGuard)
  @Roles(RolUsuario.ADMIN, RolUsuario.CAJERO)
  async hornearLotesBatch(@Req() req: any, @Body() dto: BatchProduccionDto) {
    const usuarioId = req.user?.userId || req.user?.id || req.user?.sub;
    return this.hornearLotesBatchUseCase.execute({
      items: dto.items || [],
      usuarioId,
      notas: dto.notas,
    });
  }
}
