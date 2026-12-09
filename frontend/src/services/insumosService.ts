import { API_URL, authFetch } from './api';

export interface Insumo {
  id: string;
  nombre: string;
  unidadMedida: 'gramos' | 'ml' | 'unidades';
  cantidadEmpaque: number;
  precioCompra: number;
  costoUnitario: number;
  stockActual: number;
  stockMinimo: number;
  createdAt?: string;
  updatedAt?: string;
}

export async function fetchInsumosApi(): Promise<Insumo[]> {
  try {
    const res = await authFetch(`${API_URL}/insumos`);
    if (res.status === 401) {
      return [];
    }
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) return data;
    }
  } catch (err) {
    console.error('Error al consultar insumos de la API:', err);
  }
  return [];
}

export async function createInsumoApi(insumo: Omit<Insumo, 'id' | 'costoUnitario' | 'createdAt' | 'updatedAt'>): Promise<Insumo> {
  const res = await authFetch(`${API_URL}/insumos`, {
    method: 'POST',
    body: JSON.stringify(insumo),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'Error al guardar el insumo en el servidor');
  }

  return await res.json();
}

export async function updateInsumoApi(id: string, insumo: Partial<Insumo>): Promise<Insumo> {
  const res = await authFetch(`${API_URL}/insumos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(insumo),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || 'Error al actualizar el insumo');
  }

  return await res.json();
}

export async function deleteInsumoApi(id: string): Promise<boolean> {
  const res = await authFetch(`${API_URL}/insumos/${id}`, {
    method: 'DELETE',
  });

  if (!res.ok) {
    throw new Error('Error al eliminar el insumo de la base de datos');
  }

  return true;
}
