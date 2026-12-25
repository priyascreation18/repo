export const AVAILABILITY = ['Available', 'Sold', 'Reserved', 'Limited Stock', 'Custom Order Available'] as const;
export const REQUEST_STATUS = ['Submitted', 'Under Review', 'Accepted', 'In Progress', 'Completed', 'Rejected'] as const;
export type Availability = (typeof AVAILABILITY)[number];
type RequestStatus = (typeof REQUEST_STATUS)[number];
export type ContactMethod = 'whatsapp' | 'phone' | 'email';

export interface Artwork {
  id: string; title: string; description: string; image_urls: string[]; category: string;
  price: number; original_price: number | null; availability_status: Availability;
  stock_quantity: number | null; is_limited_offer: boolean; offer_expiry: string | null;
  is_featured: boolean; is_published: boolean; dimensions: string; materials: string;
  customization_available: boolean; estimated_delivery: string; popularity: number;
  created_at: string; updated_at: string;
  offer_active?: boolean; current_price?: number; // from the artwork_listing view
}
export interface Profile { id: string; full_name: string; email: string; role: 'customer' | 'admin'; created_at: string }
export const FESTIVALS = ['none', 'christmas', 'newyear', 'diwali'] as const;
export type Festival = (typeof FESTIVALS)[number];
export interface Settings {
  festival: Festival;
  business_name: string; site_url: string; artist_name: string; whatsapp_number: string; phone_number: string; email: string;
  about_text: string; social_links: Record<string, string>; banner_title: string; banner_subtitle: string;
}
export interface Customization { colors: string; size: string; frame: string; text: string; gift: boolean; notes: string }
export interface Inquiry {
  id: string; user_id: string; artwork_id: string | null; artwork_title: string; contact_method: ContactMethod;
  customization_details: Customization; message: string; created_at: string;
  profiles?: { full_name: string; email: string } | null;
}
export interface CustomRequest {
  id: string; user_id: string; customer_name: string; customer_phone: string; customer_email: string; title: string; description: string;
  reference_image_urls: string[]; preferred_size: string; preferred_colors: string; budget_range: string;
  required_date: string | null; additional_instructions: string; status: RequestStatus; created_at: string;
  request_notes?: { admin_notes: string } | null;
}

export const ORDER_STATUS = ['Placed', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'] as const;
type OrderStatus = (typeof ORDER_STATUS)[number];
type CartArtwork = Pick<Artwork, 'id' | 'title' | 'image_urls' | 'price' | 'original_price' | 'is_limited_offer' | 'offer_expiry' | 'availability_status' | 'stock_quantity' | 'is_published'>;
export interface CartRow { id: string; artwork_id: string; quantity: number; customization: Partial<Customization>; artworks: CartArtwork | null }
interface OrderItem { id: string; artwork_id: string | null; title: string; unit_price: number; quantity: number; customization: Partial<Customization> }
export interface Order {
  id: string; order_no: number; user_id: string; customer_name: string; phone: string; email: string; address: string;
  notes: string; status: OrderStatus; total: number; created_at: string; order_items: OrderItem[];
}
