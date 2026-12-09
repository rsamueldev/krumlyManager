import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  BatchProduccionItem,
  PRODUCCION_REPOSITORY_PORT,
  ProduccionRepositoryPort,
} from '../../../domain/ports/produccion-repository.port';

@Injectable()
export class SimularProduccionBatchUseCase {
  constructor(
    @Inject(PRODUCCION_REPOSITORY_PORT)
    private readonly produccionRepo: ProduccionRepositoryPort,
  ) {}

  async execute(items: BatchProduccionItem[]) {
    if (!Array.isArray(items) || items.length === 0) {
      return { puedoProducir: false, consumoInsumos: [] };
    }
    return this.produccionRepo.simularProduccionBatch(items);
  }
}

@Injectable()
export class RegistrarLotesBatchUseCase {
  constructor(
    @Inject(PRODUCCION_REPOSITORY_PORT)
    private readonly produccionRepo: ProduccionRepositoryPort,
  ) {}

  async execute(input: { items: BatchProduccionItem[]; usuarioId: string; notas?: string }) {
    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new BadRequestException('Debe agregar al menos un producto a la tanda.');
    }
    if (!input.usuarioId || input.usuarioId.trim() === '') {
      throw new BadRequestException('ID de usuario no proporcionado.');
    }
    return this.produccionRepo.registrarLotesBatch(input);
  }
}

@Injectable()
export class SimularHorneadoBatchUseCase {
  constructor(
    @Inject(PRODUCCION_REPOSITORY_PORT)
    private readonly produccionRepo: ProduccionRepositoryPort,
  ) {}

  async execute(items: BatchProduccionItem[]) {
    if (!Array.isArray(items) || items.length === 0) {
      return { puedoHornear: false, consumoCongelador: [], consumoEmpaque: [] };
    }
    return this.produccionRepo.simularHorneadoBatch(items);
  }
}

@Injectable()
export class HornearLotesBatchUseCase {
  constructor(
    @Inject(PRODUCCION_REPOSITORY_PORT)
    private readonly produccionRepo: ProduccionRepositoryPort,
  ) {}

  async execute(input: { items: BatchProduccionItem[]; usuarioId: string; notas?: string }) {
    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new BadRequestException('Debe agregar al menos un producto a la tanda.');
    }
    if (!input.usuarioId || input.usuarioId.trim() === '') {
      throw new BadRequestException('ID de usuario no proporcionado.');
    }
    return this.produccionRepo.hornearLotesBatch(input);
  }
}
