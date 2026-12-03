import { Body, Controller, Get, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, Max, Min } from 'class-validator';
import { Roles } from '../common/auth.decorators';
import { Role } from '../common/enums';
import { FuelService } from './fuel.service';

class SetFuelDto {
  @IsOptional() @IsNumber() @Min(300) @Max(5000) price?: number;
  @IsOptional() @IsBoolean() auto?: boolean;
}

@ApiTags('admin')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/pricing')
export class PricingController {
  constructor(private readonly fuel: FuelService) {}

  @Get()
  @ApiOperation({ summary: 'Current petrol price used in fares, where it came from and when it was last checked' })
  get() { return this.fuel.current(); }

  @Put()
  @ApiOperation({ summary: 'Pin the petrol price by hand (turns auto-update off) or switch auto-update on/off' })
  set(@Body() dto: SetFuelDto) { return this.fuel.set(dto); }

  @Post('refresh')
  @ApiOperation({ summary: 'Fetch the latest petrol price now' })
  refresh() { return this.fuel.refresh(true); }
}
