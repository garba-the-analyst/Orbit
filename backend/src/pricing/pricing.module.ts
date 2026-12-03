import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppSetting } from './app-setting.entity';
import { FuelService } from './fuel.service';
import { PricingController } from './pricing.controller';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([AppSetting])],
  controllers: [PricingController],
  providers: [FuelService],
  exports: [FuelService],
})
export class PricingModule {}
