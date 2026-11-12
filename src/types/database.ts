export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          role: "admin" | "sales" | "warehouse";
          created_at: string;
          updated_at: string;
          fiscal_year_start: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          role?: "admin" | "sales" | "warehouse";
        };
        Update: {
          full_name?: string;
          role?: "admin" | "sales" | "warehouse";
          updated_at?: string;
          fiscal_year_start?: string;
        };
        Relationships: [];
      };
      customers: {
        Row: {
          id: string;
          name: string;
          location: string;
          email: string;
          phone: string;
          since: string;
          created_at: string;
          active: boolean;
          deleted_at: string | null;
          qbo_updated_at: string | null;
          qbo_sync_token: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          location?: string;
          email: string;
          phone?: string;
          since?: string;
          active?: boolean;
          deleted_at?: string | null;
          qbo_updated_at?: string | null;
          qbo_sync_token?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["customers"]["Insert"]>;
        Relationships: [];
      };
      products: {
        Row: {
          id: string;
          name: string;
          description: string;
          sku: string;
          category: string;
          quantity_on_hand: number;
          reorder_point: number;
          average_price: number;
          created_at: string;
          active: boolean;
          deleted_at: string | null;
          qbo_updated_at: string | null;
          qbo_sync_token: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string;
          sku: string;
          category: string;
          quantity_on_hand?: number;
          reorder_point?: number;
          average_price?: number;
          active?: boolean;
          deleted_at?: string | null;
          qbo_updated_at?: string | null;
          qbo_sync_token?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["products"]["Insert"]>;
        Relationships: [];
      };
      inventory_lots: {
        Row: {
          id: string;
          product_id: string;
          purchased_at: string;
          original_quantity: number;
          remaining_quantity: number;
          unit_cost: number;
          supplier: string;
          created_at: string;
          active: boolean;
          deleted_at: string | null;
          qbo_purchase_id: string | null;
          qbo_updated_at: string | null;
          qbo_sync_token: string | null;
        };
        Insert: {
          id?: string;
          product_id: string;
          purchased_at: string;
          original_quantity: number;
          remaining_quantity: number;
          unit_cost: number;
          supplier: string;
          active?: boolean;
          deleted_at?: string | null;
          qbo_purchase_id?: string | null;
          qbo_updated_at?: string | null;
          qbo_sync_token?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["inventory_lots"]["Insert"]
        >;
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          number: string;
          customer_id: string;
          ordered_at: string;
          status: "Paid" | "Pending" | "Overdue";
          created_at: string;
          deleted_at: string | null;
          qbo_updated_at: string | null;
          qbo_sync_token: string | null;
        };
        Insert: {
          id?: string;
          number: string;
          customer_id: string;
          ordered_at?: string;
          status?: "Paid" | "Pending" | "Overdue";
          deleted_at?: string | null;
          qbo_updated_at?: string | null;
          qbo_sync_token?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["orders"]["Insert"]>;
        Relationships: [];
      };
      order_freight: {
        Row: { order_id: string; cost: number };
        Insert: { order_id: string; cost: number };
        Update: { cost?: number };
        Relationships: [];
      };
      order_items: {
        Row: {
          id: string;
          order_id: string;
          product_id: string;
          quantity: number;
          unit_price: number;
        };
        Insert: {
          id?: string;
          order_id: string;
          product_id: string;
          quantity: number;
          unit_price: number;
        };
        Update: Partial<Database["public"]["Tables"]["order_items"]["Insert"]>;
        Relationships: [];
      };
      fifo_consumptions: {
        Row: {
          id: string;
          order_item_id: string;
          inventory_lot_id: string;
          label: string;
          quantity: number;
          unit_cost: number;
        };
        Insert: {
          id?: string;
          order_item_id: string;
          inventory_lot_id: string;
          label: string;
          quantity: number;
          unit_cost: number;
        };
        Update: Partial<
          Database["public"]["Tables"]["fifo_consumptions"]["Insert"]
        >;
        Relationships: [];
      };
      order_item_dropships: {
        Row: {
          order_item_id: string;
          supplier: string;
          quantity: number;
          unit_cost: number;
          fulfilled_at: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          order_item_id: string;
          supplier: string;
          quantity: number;
          unit_cost: number;
          fulfilled_at: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["order_item_dropships"]["Insert"]
        >;
        Relationships: [];
      };
      customer_notes: {
        Row: {
          id: string;
          customer_id: string;
          body: string;
          author: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          customer_id: string;
          body: string;
          author: string;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["customer_notes"]["Insert"]
        >;
        Relationships: [];
      };
      calendar_events: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          kind: "meeting" | "deadline";
          starts_at: string;
          notes: string;
          notify_minutes_before: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          kind?: "meeting" | "deadline";
          starts_at: string;
          notes?: string;
          notify_minutes_before?: number | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["calendar_events"]["Insert"]
        >;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_fifo_allocated_quantities: {
        Args: Record<PropertyKey, never>;
        Returns: {
          order_item_id: string;
          quantity: number;
        }[];
      };
      set_fiscal_year_start: { Args: { p_start: string }; Returns: string };
      add_inventory_purchase: {
        Args: {
          p_supplier: string;
          p_product_id: string;
          p_purchased_at: string;
          p_quantity: number;
          p_unit_cost: number;
        };
        Returns: string;
      };
      add_inventory_purchases: {
        Args: {
          p_supplier: string;
          p_purchased_at: string;
          p_items: Json;
        };
        Returns: string[];
      };
      update_inventory_purchase: {
        Args: {
          p_lot_id: string;
          p_supplier: string;
          p_product_id: string;
          p_purchased_at: string;
          p_quantity: number;
          p_unit_cost: number;
        };
        Returns: undefined;
      };
      delete_inventory_purchase: {
        Args: {
          p_lot_id: string;
        };
        Returns: undefined;
      };
      set_order_item_dropship: {
        Args: {
          p_order_item_id: string;
          p_supplier: string | null;
          p_quantity: number;
          p_unit_cost: number | null;
          p_fulfilled_at: string | null;
        };
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
