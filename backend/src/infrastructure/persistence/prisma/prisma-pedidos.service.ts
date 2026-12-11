import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EstadoPedido, MetodoPago, TipoEntrega } from '@prisma/client';
import { PrismaService } from './prisma.service';

export interface CrearPedidoInput {
  clienteId?: string;
  clienteNombre: string;
  clienteTelefono?: string;
  fechaEntrega: string;
  tipoEntrega?: TipoEntrega;
  direccionEntrega?: string;
  abonoUsd?: number;
  notas?: string;
  detalles: Array<{
    productoId: string;
    cantidad: number;
    precioUnitario?: number;
  }>;
}

export interface CobrarPedidoInput {
  pagos: Array<{
    metodoPago: MetodoPago;
    montoUsd: number;
    montoVes?: number;
    tasaCambio?: number;
    referenciaPago?: string;
  }>;
}

@Injectable()
export class PrismaPedidosService {
  constructor(private readonly prisma: PrismaService) {}

  private mapPedido(p: any) {
    const totalPedido = Number(p.totalPedido) || 0;
    const abonoUsd = Number(p.abonoUsd) || 0;
    let costoEstimadoUsd = 0;

    const detalles = (p.detalles || []).map((d: any) => {
      const costoUnit = Number(d.producto?.costoDirectoTotal) || 0;
      costoEstimadoUsd += costoUnit * d.cantidad;
      return {
        id: d.id,
        productoId: d.productoId,
        cantidad: d.cantidad,
        precioUnitario: Number(d.precioUnitario),
        subtotal: Number(d.subtotal),
        producto: d.producto
          ? {
              id: d.producto.id,
              nombre: d.producto.nombre,
              costoDirectoTotal: costoUnit,
              precioVenta: Number(d.producto.precioVenta),
              stockActual: d.producto.stockActual,
              esCombo: d.producto.esCombo,
            }
          : undefined,
      };
    });

    return {
      id: p.id,
      codigoPedido: p.codigoPedido,
      clienteId: p.clienteId,
      clienteNombre: p.clienteNombre,
      clienteTelefono: p.clienteTelefono,
      fechaEntrega: p.fechaEntrega,
      tipoEntrega: p.tipoEntrega,
      direccionEntrega: p.direccionEntrega,
      estado: p.estado,
      totalPedido,
      abonoUsd,
      saldoPendienteUsd: Math.max(0, Number((totalPedido - abonoUsd).toFixed(2))),
      costoEstimadoUsd: Number(costoEstimadoUsd.toFixed(2)),
      gananciaEstimadaUsd: Number((totalPedido - costoEstimadoUsd).toFixed(2)),
      notas: p.notas,
      ventaId: p.ventaId,
      usuarioId: p.usuarioId,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      cliente: p.cliente || null,
      usuario: p.usuario || null,
      detalles,
    };
  }

  async listarPedidos() {
    const list = await this.prisma.pedido.findMany({
      orderBy: { fechaEntrega: 'asc' },
      include: {
        cliente: { select: { id: true, nombre: true, telefono: true } },
        usuario: { select: { id: true, username: true } },
        detalles: {
          include: {
            producto: {
              select: {
                id: true,
                nombre: true,
                costoDirectoTotal: true,
                precioVenta: true,
                stockActual: true,
                esCombo: true,
              },
            },
          },
        },
      },
    });

    return list.map((p) => this.mapPedido(p));
  }

  async crearPedido(usuarioId: string, input: CrearPedidoInput) {
    if (!input.clienteNombre || !input.clienteNombre.trim()) {
      throw new BadRequestException('El nombre del cliente es obligatorio.');
    }
    if (!input.fechaEntrega) {
      throw new BadRequestException('La fecha de entrega es obligatoria.');
    }
    if (!Array.isArray(input.detalles) || input.detalles.length === 0) {
      throw new BadRequestException('Debe agregar al menos un producto al pedido.');
    }

    const fechaEntregaDate = new Date(input.fechaEntrega);
    if (isNaN(fechaEntregaDate.getTime())) {
      throw new BadRequestException('La fecha de entrega no es válida.');
    }

    const productIds = Array.from(new Set(input.detalles.map((d) => d.productoId)));
    const productosDb = await this.prisma.producto.findMany({
      where: { id: { in: productIds } },
    });
    const prodMap = new Map(productosDb.map((p) => [p.id, p]));

    let totalPedido = 0;
    const detallesData = input.detalles.map((d) => {
      const prod = prodMap.get(d.productoId);
      if (!prod) {
        throw new NotFoundException(`Producto con ID ${d.productoId} no encontrado.`);
      }
      const cantidad = Math.floor(Number(d.cantidad) || 0);
      if (cantidad <= 0) {
        throw new BadRequestException(`Cantidad inválida para ${prod.nombre}.`);
      }
      const precioUnitario =
        d.precioUnitario !== undefined && Number(d.precioUnitario) > 0
          ? Number(d.precioUnitario)
          : Number(prod.precioVenta);
      const subtotal = Number((precioUnitario * cantidad).toFixed(2));
      totalPedido += subtotal;
      return {
        productoId: prod.id,
        cantidad,
        precioUnitario,
        subtotal,
      };
    });

    totalPedido = Number(totalPedido.toFixed(2));
    const abonoUsd = Math.max(0, Math.min(totalPedido, Number(input.abonoUsd || 0)));
    const codigoPedido = `PED-${Date.now().toString().slice(-6)}`;

    const created = await this.prisma.pedido.create({
      data: {
        codigoPedido,
        clienteId: input.clienteId || null,
        clienteNombre: input.clienteNombre.trim(),
        clienteTelefono: input.clienteTelefono?.trim() || null,
        fechaEntrega: fechaEntregaDate,
        tipoEntrega: input.tipoEntrega || 'retiro',
        direccionEntrega: input.direccionEntrega?.trim() || null,
        estado: 'pendiente',
        totalPedido,
        abonoUsd,
        notas: input.notas?.trim() || null,
        usuarioId,
        detalles: {
          create: detallesData,
        },
      },
      include: {
        cliente: { select: { id: true, nombre: true, telefono: true } },
        usuario: { select: { id: true, username: true } },
        detalles: {
          include: {
            producto: {
              select: {
                id: true,
                nombre: true,
                costoDirectoTotal: true,
                precioVenta: true,
                stockActual: true,
                esCombo: true,
              },
            },
          },
        },
      },
    });

    return this.mapPedido(created);
  }

  async actualizarPedido(id: string, input: CrearPedidoInput) {
    const existente = await this.prisma.pedido.findUnique({ where: { id } });
    if (!existente) {
      throw new NotFoundException('Pedido no encontrado.');
    }
    if (existente.estado === 'pagado' || existente.estado === 'cancelado') {
      throw new BadRequestException(`No se puede editar un pedido que ya está ${existente.estado}.`);
    }
    if (!input.clienteNombre || !input.clienteNombre.trim()) {
      throw new BadRequestException('El nombre del cliente es obligatorio.');
    }
    if (!input.fechaEntrega) {
      throw new BadRequestException('La fecha de entrega es obligatoria.');
    }
    if (!Array.isArray(input.detalles) || input.detalles.length === 0) {
      throw new BadRequestException('Debe agregar al menos un producto al pedido.');
    }

    const fechaEntregaDate = new Date(input.fechaEntrega);
    if (isNaN(fechaEntregaDate.getTime())) {
      throw new BadRequestException('La fecha de entrega no es válida.');
    }

    const productIds = Array.from(new Set(input.detalles.map((d) => d.productoId)));
    const productosDb = await this.prisma.producto.findMany({
      where: { id: { in: productIds } },
    });
    const prodMap = new Map(productosDb.map((p) => [p.id, p]));

    let totalPedido = 0;
    const detallesData = input.detalles.map((d) => {
      const prod = prodMap.get(d.productoId);
      if (!prod) {
        throw new NotFoundException(`Producto con ID ${d.productoId} no encontrado.`);
      }
      const cantidad = Math.floor(Number(d.cantidad) || 0);
      if (cantidad <= 0) {
        throw new BadRequestException(`Cantidad inválida para ${prod.nombre}.`);
      }
      const precioUnitario =
        d.precioUnitario !== undefined && Number(d.precioUnitario) > 0
          ? Number(d.precioUnitario)
          : Number(prod.precioVenta);
      const subtotal = Number((precioUnitario * cantidad).toFixed(2));
      totalPedido += subtotal;
      return {
        productoId: prod.id,
        cantidad,
        precioUnitario,
        subtotal,
      };
    });

    totalPedido = Number(totalPedido.toFixed(2));
    const abonoUsd = Math.max(0, Math.min(totalPedido, Number(input.abonoUsd || 0)));

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.pedidoDetalle.deleteMany({ where: { pedidoId: id } });
      return await tx.pedido.update({
        where: { id },
        data: {
          clienteId: input.clienteId || null,
          clienteNombre: input.clienteNombre.trim(),
          clienteTelefono: input.clienteTelefono?.trim() || null,
          fechaEntrega: fechaEntregaDate,
          tipoEntrega: input.tipoEntrega || 'retiro',
          direccionEntrega: input.direccionEntrega?.trim() || null,
          totalPedido,
          abonoUsd,
          notas: input.notas?.trim() || null,
          detalles: {
            create: detallesData,
          },
        },
        include: {
          cliente: { select: { id: true, nombre: true, telefono: true } },
          usuario: { select: { id: true, username: true } },
          detalles: {
            include: {
              producto: {
                select: {
                  id: true,
                  nombre: true,
                  costoDirectoTotal: true,
                  precioVenta: true,
                  stockActual: true,
                  esCombo: true,
                },
              },
            },
          },
        },
      });
    });

    return this.mapPedido(updated);
  }

  async cambiarEstado(id: string, nuevoEstado: EstadoPedido) {
    const pedido = await this.prisma.pedido.findUnique({ where: { id } });
    if (!pedido) {
      throw new NotFoundException('Pedido no encontrado.');
    }

    if (pedido.estado === 'pagado' || pedido.estado === 'cancelado') {
      throw new BadRequestException(`No se puede cambiar el estado de un pedido que ya está ${pedido.estado}.`);
    }

    if (nuevoEstado === 'pagado') {
      throw new BadRequestException('Para marcar como pagado debes usar la acción de cobro.');
    }

    const updated = await this.prisma.pedido.update({
      where: { id },
      data: { estado: nuevoEstado },
      include: {
        cliente: { select: { id: true, nombre: true, telefono: true } },
        usuario: { select: { id: true, username: true } },
        detalles: {
          include: {
            producto: {
              select: {
                id: true,
                nombre: true,
                costoDirectoTotal: true,
                precioVenta: true,
                stockActual: true,
                esCombo: true,
              },
            },
          },
        },
      },
    });

    return this.mapPedido(updated);
  }

  async registrarAbono(id: string, montoUsd: number) {
    const pedido = await this.prisma.pedido.findUnique({ where: { id } });
    if (!pedido) throw new NotFoundException('Pedido no encontrado.');
    if (pedido.estado === 'pagado' || pedido.estado === 'cancelado') {
      throw new BadRequestException(`No se puede abonar a un pedido ${pedido.estado}.`);
    }
    if (pedido.ventaId) {
      throw new BadRequestException('Este pedido ya fue pagado en su totalidad.');
    }
    const abono = Number(montoUsd) || 0;
    if (abono <= 0) {
      throw new BadRequestException('El monto del abono debe ser mayor a cero.');
    }

    const total = Number(pedido.totalPedido);
    const nuevoAbono = Math.min(total, Number((Number(pedido.abonoUsd) + abono).toFixed(2)));

    const updated = await this.prisma.pedido.update({
      where: { id },
      data: { abonoUsd: nuevoAbono },
      include: {
        cliente: { select: { id: true, nombre: true, telefono: true } },
        usuario: { select: { id: true, username: true } },
        detalles: {
          include: {
            producto: {
              select: {
                id: true,
                nombre: true,
                costoDirectoTotal: true,
                precioVenta: true,
                stockActual: true,
                esCombo: true,
              },
            },
          },
        },
      },
    });

    return this.mapPedido(updated);
  }

  async marcarEntregado(id: string) {
    const pedido = await this.prisma.pedido.findUnique({
      where: { id },
      include: { detalles: true },
    });
    if (!pedido) throw new NotFoundException('Pedido no encontrado.');
    if (!pedido.ventaId) {
      throw new BadRequestException('El pedido debe estar pagado antes de marcarlo como entregado.');
    }
    if (pedido.estado === 'pagado') {
      throw new BadRequestException('Este pedido ya fue entregado.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const d of pedido.detalles) {
        await tx.producto.update({
          where: { id: d.productoId },
          data: { stockActual: { decrement: d.cantidad } },
        });
      }

      return await tx.pedido.update({
        where: { id },
        data: { estado: 'pagado' },
        include: {
          cliente: { select: { id: true, nombre: true, telefono: true } },
          usuario: { select: { id: true, username: true } },
          detalles: {
            include: {
              producto: {
                select: {
                  id: true,
                  nombre: true,
                  costoDirectoTotal: true,
                  precioVenta: true,
                  stockActual: true,
                  esCombo: true,
                },
              },
            },
          },
        },
      });
    });

    return this.mapPedido(updated);
  }

  async cobrarPedido(id: string, usuarioId: string, input: CobrarPedidoInput) {
    const pedido = await this.prisma.pedido.findUnique({
      where: { id },
      include: { detalles: true },
    });

    if (!pedido) {
      throw new NotFoundException('Pedido no encontrado.');
    }
    if (pedido.ventaId || pedido.estado === 'pagado') {
      throw new BadRequestException('Este pedido ya fue cobrado y convertido en venta.');
    }
    if (pedido.estado === 'cancelado') {
      throw new BadRequestException('No se puede cobrar un pedido cancelado.');
    }
    if (!Array.isArray(input.pagos) || input.pagos.length === 0) {
      throw new BadRequestException('Debe registrar al menos un método de pago.');
    }

    const totalVenta = Number(pedido.totalPedido);
    const codigoVenta = `VNT-${Date.now().toString().slice(-6)}`;
    const yaEstabaListo = pedido.estado === 'listo';

    const updated = await this.prisma.$transaction(
      async (tx) => {
        const venta = await tx.venta.create({
          data: {
            codigoVenta,
            clienteId: pedido.clienteId || null,
            totalVenta,
            estadoSincronizacion: 'online',
            usuarioId,
            detalles: {
              create: pedido.detalles.map((d) => ({
                productoId: d.productoId,
                cantidad: d.cantidad,
                precioUnitario: Number(d.precioUnitario),
                subtotal: Number(d.subtotal),
              })),
            },
            pagos: {
              create: input.pagos.map((p) => ({
                metodoPago: p.metodoPago,
                montoUsd: Number(p.montoUsd),
                montoVes: p.montoVes !== undefined ? Number(p.montoVes) : null,
                tasaCambio: p.tasaCambio !== undefined ? Number(p.tasaCambio) : null,
                referenciaPago: p.referenciaPago?.trim() || null,
              })),
            },
          },
        });

        // Solo descontar stock de venta si el pedido ya estaba listo para entregar
        if (yaEstabaListo) {
          for (const d of pedido.detalles) {
            await tx.producto.update({
              where: { id: d.productoId },
              data: { stockActual: { decrement: d.cantidad } },
            });
          }
        }

        return await tx.pedido.update({
          where: { id },
          data: {
            estado: yaEstabaListo ? 'pagado' : pedido.estado,
            abonoUsd: totalVenta,
            ventaId: venta.id,
          },
          include: {
            cliente: { select: { id: true, nombre: true, telefono: true } },
            usuario: { select: { id: true, username: true } },
            detalles: {
              include: {
                producto: {
                  select: {
                    id: true,
                    nombre: true,
                    costoDirectoTotal: true,
                    precioVenta: true,
                    stockActual: true,
                    esCombo: true,
                  },
                },
              },
            },
          },
        });
      },
      { maxWait: 15000, timeout: 30000 },
    );

    return this.mapPedido(updated);
  }
}
