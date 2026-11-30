import { Controller, Get, Header, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { PageQueryDto } from '../../common/http/pagination';
import { ProductQueryDto } from './catalog.dto';
import { CatalogService } from './catalog.service';

const CACHE = 'public, max-age=60, s-maxage=300, stale-while-revalidate=600';

@ApiTags('catalog')
@Public()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('products')
  @Header('Cache-Control', CACHE)
  products(@Query() query: ProductQueryDto) {
    return this.catalog.listProducts(query);
  }

  @Get('price-range')
  @Header('Cache-Control', CACHE)
  priceRange() {
    return this.catalog.priceRange();
  }

  @Get('suggest')
  @Header('Cache-Control', CACHE)
  suggest(@Query('q') q: string) {
    return this.catalog.suggest(q);
  }

  @Get('products/:slug')
  @Header('Cache-Control', CACHE)
  product(@Param('slug') slug: string) {
    return this.catalog.productBySlug(slug);
  }

  @Get('products/:id/reviews')
  reviews(@Param('id', ParseUUIDPipe) id: string, @Query() query: PageQueryDto) {
    return this.catalog.reviews(id, query);
  }

  @Get('categories')
  @Header('Cache-Control', CACHE)
  categories() {
    return this.catalog.categories();
  }

  @Get('categories/:slug')
  @Header('Cache-Control', CACHE)
  category(@Param('slug') slug: string) {
    return this.catalog.categoryBySlug(slug);
  }

  @Get('collections')
  @Header('Cache-Control', CACHE)
  collections() {
    return this.catalog.collections();
  }

  @Get('collections/:slug')
  @Header('Cache-Control', CACHE)
  collection(@Param('slug') slug: string) {
    return this.catalog.collectionBySlug(slug);
  }
}
