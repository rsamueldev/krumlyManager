import { API_URL, authFetch } from './api';
import { VentaPagoPayload } from './ventasService';

export type EstadoPedido = 'pendiente' | 'en_preparacion' | 'listo' | 'pagado' | 'cancelado';
export type TipoEntrega = 'retiro' | 'delivery';

export interface PedidoDetalle {
  id: string;
  productoId: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  producto?: {
    id: string;
    nombre: string;
    costoDirectoTotal: number;
    precioVenta: number;
    stockActual: number;
    esCombo?: boolean;
  };
}

export interface Pedido {
  id: string;
  codigoPedido: string;
  clienteId?: string | null;
  clienteNombre: string;
  clienteTelefono?: string | null;
  fechaEntrega: string;
  tipoEntrega: TipoEntrega;
  direccionEntrega?: string | null;
  estado: EstadoPedido;
  totalPedido: number;
  abonoUsd: number;
  saldoPendienteUsd: number;
  costoEstimadoUsd: number;
  gananciaEstimadaUsd: number;
  notas?: string | null;
  ventaId?: string | null;
  usuarioId: string;
  createdAt: string;
  updatedAt?: string;
  cliente?: { id: string; nombre: string; telefono?: string | null } | null;
  usuario?: { id: string; username: string } | null;
  detalles: PedidoDetalle[];
}

export interface CrearPedidoPayload {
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

export async function fetchPedidosApi(): Promise<Pedido[]> {
  try {
    const res = await authFetch(`${API_URL}/pedidos`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) return data;
    }
  } catch (err) {
    console.error('Error al consultar pedidos:', err);
  }
  return [];
}

export async function createPedidoApi(payload: CrearPedidoPayload): Promise<Pedido> {
  const res = await authFetch(`${API_URL}/pedidos`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const message = Array.isArray(errData.message)
      ? errData.message.join(', ')
      : errData.message || 'Error al registrar el pedido';
    throw new Error(message);
  }

  return await res.json();
}

export async function updatePedidoApi(id: string, payload: CrearPedidoPayload): Promise<Pedido> {
  const res = await authFetch(`${API_URL}/pedidos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const message = Array.isArray(errData.message)
      ? errData.message.join(', ')
      : errData.message || 'Error al actualizar el pedido';
    throw new Error(message);
  }

  return await res.json();
}

export async function cambiarEstadoPedidoApi(id: string, estado: EstadoPedido): Promise<Pedido> {
  const res = await authFetch(`${API_URL}/pedidos/${id}/estado`, {
    method: 'PATCH',
    body: JSON.stringify({ estado }),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'Error al actualizar el estado del pedido');
  }

  return await res.json();
}

export async function registrarAbonoPedidoApi(id: string, montoUsd: number): Promise<Pedido> {
  const res = await authFetch(`${API_URL}/pedidos/${id}/abono`, {
    method: 'POST',
    body: JSON.stringify({ montoUsd }),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'Error al registrar el abono');
  }

  return await res.json();
}

export async function entregarPedidoApi(id: string): Promise<Pedido> {
  const res = await authFetch(`${API_URL}/pedidos/${id}/entregar`, {
    method: 'POST',
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'Error al marcar el pedido como entregado');
  }

  return await res.json();
}

export async function cobrarPedidoApi(id: string, pagos: VentaPagoPayload[]): Promise<Pedido> {
  const res = await authFetch(`${API_URL}/pedidos/${id}/cobrar`, {
    method: 'POST',
    body: JSON.stringify({ pagos }),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'Error al cobrar el pedido');
  }

  return await res.json();
}
