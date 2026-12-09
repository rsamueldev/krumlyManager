import { Module } from '@nestjs/common';
import { PedidosController } from '../controllers/pedidos.controller';
import { PrismaModule } from '../persistence/prisma/prisma.module';
import { PrismaPedidosService } from '../persistence/prisma/prisma-pedidos.service';

@Module({
  imports: [PrismaModule],
  controllers: [PedidosController],
  providers: [PrismaPedidosService],
  exports: [PrismaPedidosService],
})
export class PedidosModule {}
