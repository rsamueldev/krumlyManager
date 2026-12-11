import { Body, Controller, Get, Param, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { EstadoPedido } from '@prisma/client';
import { RolUsuario } from '../../domain/entities/usuario.entity';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  CobrarPedidoInput,
  CrearPedidoInput,
  PrismaPedidosService,
} from '../persistence/prisma/prisma-pedidos.service';

@Controller('pedidos')
@UseGuards(JwtAuthGuard)
export class PedidosController {
  constructor(private readonly pedidosService: PrismaPedidosService) {}

  @Get()
  async listar() {
    return this.pedidosService.listarPedidos();
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(RolUsuario.ADMIN, RolUsuario.CAJERO)
  async crear(@Req() req: any, @Body() body: CrearPedidoInput) {
    const usuarioId = req.user?.userId || req.user?.id || req.user?.sub;
    return this.pedidosService.crearPedido(usuarioId, body);
  }

  @Put(':id')
  @UseGuards(RolesGuard)
  @Roles(RolUsuario.ADMIN, RolUsuario.CAJERO)
  async actualizar(@Param('id') id: string, @Body() body: CrearPedidoInput) {
    return this.pedidosService.actualizarPedido(id, body);
  }

  @Patch(':id/estado')
  @UseGuards(RolesGuard)
  @Roles(RolUsuario.ADMIN, RolUsuario.CAJERO)
  async cambiarEstado(@Param('id') id: string, @Body() body: { estado: EstadoPedido }) {
    return this.pedidosService.cambiarEstado(id, body.estado);
  }

  @Post(':id/abono')
  @UseGuards(RolesGuard)
  @Roles(RolUsuario.ADMIN, RolUsuario.CAJERO)
  async registrarAbono(@Param('id') id: string, @Body() body: { montoUsd: number }) {
    return this.pedidosService.registrarAbono(id, body.montoUsd);
  }

  @Post(':id/entregar')
  @UseGuards(RolesGuard)
  @Roles(RolUsuario.ADMIN, RolUsuario.CAJERO)
  async entregar(@Param('id') id: string) {
    return this.pedidosService.marcarEntregado(id);
  }

  @Post(':id/cobrar')
  @UseGuards(RolesGuard)
  @Roles(RolUsuario.ADMIN, RolUsuario.CAJERO)
  async cobrar(@Param('id') id: string, @Req() req: any, @Body() body: CobrarPedidoInput) {
    const usuarioId = req.user?.userId || req.user?.id || req.user?.sub;
    return this.pedidosService.cobrarPedido(id, usuarioId, body);
  }
}
