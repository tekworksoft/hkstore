import { Carousel } from '../ui/Carousel';
import { memo } from 'react';
import { Link } from 'react-router';
import { ProductCard as Product } from '@/lib/types';
import { useWishlist } from '@/hooks/useWishlist';
import { useCart } from '@/providers/CartProvider';
import { Button } from '../ui/Button';
import { Price, ProductImage, Rating, SaleBadge } from '../ui/Display';
import { Skeleton } from '../ui/Feedback';
import { Icon } from '../ui/Icon';

export const ProductCard = memo(function ProductCard({ product, priority }: { product: Product; priority?: boolean }) {
  const { add, pending } = useCart();
  const wishlist = useWishlist();
  const [primary, secondary] = product.images;
  const saved = wishlist.has(product.id);
  const href = `/products/${product.slug}`;

  return (
    <article className="product-card">
      <div className="product-card-media">
        <ProductImage image={primary} seed={product.slug} title={product.title} priority={priority} />
        {secondary && (
          <div className="product-card-alt">
            <ProductImage image={secondary} seed={product.slug} title={product.title} />
          </div>
        )}
        <div className="product-card-badges">
          {product.is_new && <span className="badge">New</span>}
          <SaleBadge price={product.price} compareAt={product.compare_at_price} />
          {!product.in_stock && <span className="badge">Sold out</span>}
        </div>
        <button className="product-card-wish" aria-pressed={saved} aria-label={saved ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`} onClick={() => wishlist.toggle(product.id)}>
          <Icon name="heart" size={18} filled={saved} />
        </button>
        {product.in_stock && (
          <div className="product-card-quick">
            {product.default_variant_id ? (
              <Button size="sm" block onClick={() => add(product.default_variant_id!, 1, product.id)} disabled={pending} icon="plus">
                Add to bag
              </Button>
            ) : (
              <Link to={href} className="btn btn-sm btn-block" tabIndex={-1}>
                Choose options
              </Link>
            )}
          </div>
        )}
      </div>
      <div className="product-card-body">
        {product.brand && <span className="product-card-brand">{product.brand}</span>}
        <Link to={href} className="product-card-title">
          {product.title}
        </Link>
        <div className="product-card-meta">
          <Price price={product.min_price ?? product.price} compareAt={product.compare_at_price} from={product.max_price > product.min_price} />
          {product.rating_count > 0 && <Rating value={product.rating_avg} count={product.rating_count} size={12} />}
        </div>
      </div>
    </article>
  );
});

export function ProductGrid({ products, loading, count = 8, priorityCount = 0, carousel = false }: { products?: Product[]; loading?: boolean; count?: number; priorityCount?: number; carousel?: boolean }) {
  if (loading || !products) {
    return (
      <div className="product-grid" aria-busy="true">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="stack" style={{ '--stack-gap': '10px' } as React.CSSProperties}>
            <Skeleton height="auto" style={{ aspectRatio: '4 / 5', borderRadius: 16 }} />
            <Skeleton width="70%" height={14} />
            <Skeleton width="35%" height={14} />
          </div>
        ))}
      </div>
    );
  }
  const cards = products.map((p, i) => <ProductCard key={p.id} product={p} priority={i < priorityCount} />);
  if (carousel) return <Carousel className="product-grid product-row" label="Products">{cards}</Carousel>;
  return <div className="product-grid">{cards}</div>;
}
