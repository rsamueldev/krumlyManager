import { LoteProduccionEntity } from '../entities/lote-produccion.entity';

export const PRODUCCION_REPOSITORY_PORT = 'PRODUCCION_REPOSITORY_PORT';

export interface ConsumoInsumoEstimado {
  insumoId: string;
  nombreInsumo: string;
  unidadMedida: string;
  stockActual: number;
  cantidadRequerida: number;
  faltante: number;
  suficiente: boolean;
}

export interface SimularProduccionResultado {
  productoId: string;
  nombreProducto: string;
  cantidadAProducir: number;
  puedoProducir: boolean;
  consumoInsumos: ConsumoInsumoEstimado[];
}

export interface ConsumoCongeladorItem {
  productoId: string;
  nombreProducto: string;
  cantidadRequerida: number;
  stockDisponible: number;
  faltante: number;
  suficiente: boolean;
}

export interface SimularHorneadoResultado {
  productoId: string;
  nombreProducto: string;
  cantidadAHornear: number;
  esCombo: boolean;
  puedoHornear: boolean;
  consumoCongelador: ConsumoCongeladorItem[];
  consumoEmpaque: ConsumoInsumoEstimado[];
}

export interface HornearLoteInput {
  productoId: string;
  cantidad: number;
  usuarioId: string;
  notas?: string;
  galletasSeleccionadas?: Array<{ productoId: string; cantidad: number }>;
}

export interface BatchProduccionItem {
  productoId: string;
  cantidad: number;
}

export interface SimularProduccionBatchResultado {
  puedoProducir: boolean;
  consumoInsumos: ConsumoInsumoEstimado[];
}

export interface SimularHorneadoBatchResultado {
  puedoHornear: boolean;
  consumoCongelador: ConsumoCongeladorItem[];
  consumoEmpaque: ConsumoInsumoEstimado[];
}

export interface ProduccionRepositoryPort {
  registrarLote(data: {
    productoId: string;
    cantidadProducida: number;
    usuarioId: string;
    notas?: string;
  }): Promise<LoteProduccionEntity>;

  simularProduccion(productoId: string, cantidadAProducir: number): Promise<SimularProduccionResultado>;

  simularProduccionBatch(items: BatchProduccionItem[]): Promise<SimularProduccionBatchResultado>;

  registrarLotesBatch(data: {
    items: BatchProduccionItem[];
    usuarioId: string;
    notas?: string;
  }): Promise<LoteProduccionEntity[]>;

  hornearLote(data: HornearLoteInput): Promise<LoteProduccionEntity>;

  simularHorneado(
    productoId: string,
    cantidad: number,
    galletasSeleccionadas?: Array<{ productoId: string; cantidad: number }>,
  ): Promise<SimularHorneadoResultado>;

  simularHorneadoBatch(items: BatchProduccionItem[]): Promise<SimularHorneadoBatchResultado>;

  hornearLotesBatch(data: {
    items: BatchProduccionItem[];
    usuarioId: string;
    notas?: string;
  }): Promise<LoteProduccionEntity[]>;

  obtenerHistorialLotes(limit?: number): Promise<LoteProduccionEntity[]>;
}
