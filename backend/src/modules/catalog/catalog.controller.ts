import { Controller, Get, Header, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { CurrentStore, RequiresOpenStore, StoreContext } from '../../common/store/store-context';
import { PageQueryDto } from '../../common/http/pagination';
import { ProductQueryDto } from './catalog.dto';
import { CatalogService } from './catalog.service';

const CACHE = 'private, max-age=60';

@ApiTags('catalog')
@Public()
@RequiresOpenStore()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('products')
  @Header('Cache-Control', CACHE)
  products(@CurrentStore() store: StoreContext, @Query() query: ProductQueryDto) {
    return this.catalog.listProducts(store.id, query);
  }

  @Get('price-range')
  @Header('Cache-Control', CACHE)
  priceRange(@CurrentStore() store: StoreContext) {
    return this.catalog.priceRange(store.id);
  }

  @Get('suggest')
  @Header('Cache-Control', CACHE)
  suggest(@CurrentStore() store: StoreContext, @Query('q') q: string) {
    return this.catalog.suggest(store.id, q);
  }

  @Get('products/:slug')
  @Header('Cache-Control', CACHE)
  product(@CurrentStore() store: StoreContext, @Param('slug') slug: string) {
    return this.catalog.productBySlug(store.id, slug);
  }

  @Get('products/:id/reviews')
  reviews(@CurrentStore() store: StoreContext, @Param('id', ParseUUIDPipe) id: string, @Query() query: PageQueryDto) {
    return this.catalog.reviews(store.id, id, query);
  }

  @Get('categories')
  @Header('Cache-Control', CACHE)
  categories(@CurrentStore() store: StoreContext) {
    return this.catalog.categories(store.id);
  }

  @Get('categories/:slug')
  @Header('Cache-Control', CACHE)
  category(@CurrentStore() store: StoreContext, @Param('slug') slug: string) {
    return this.catalog.categoryBySlug(store.id, slug);
  }

  @Get('collections')
  @Header('Cache-Control', CACHE)
  collections(@CurrentStore() store: StoreContext) {
    return this.catalog.collections(store.id);
  }

  @Get('collections/:slug')
  @Header('Cache-Control', CACHE)
  collection(@CurrentStore() store: StoreContext, @Param('slug') slug: string) {
    return this.catalog.collectionBySlug(store.id, slug);
  }
}
