export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      accounts: {
        Row: {
          archived_at: string | null;
          closing_day: number | null;
          created_at: string;
          created_by: string;
          due_day: number | null;
          id: string;
          institution_id: string;
          nickname: string;
          opening_balance_cents: number;
          opening_balance_date: string;
          owner_id: string | null;
          type: Database['public']['Enums']['account_type'];
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          closing_day?: number | null;
          created_at: string;
          created_by: string;
          due_day?: number | null;
          id: string;
          institution_id: string;
          nickname: string;
          opening_balance_cents?: number;
          opening_balance_date: string;
          owner_id?: string | null;
          type: Database['public']['Enums']['account_type'];
          updated_at: string;
          updated_by: string;
        };
        Update: {
          archived_at?: string | null;
          closing_day?: number | null;
          created_at?: string;
          created_by?: string;
          due_day?: number | null;
          id?: string;
          institution_id?: string;
          nickname?: string;
          opening_balance_cents?: number;
          opening_balance_date?: string;
          owner_id?: string | null;
          type?: Database['public']['Enums']['account_type'];
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'accounts_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'accounts_institution_id_fkey';
            columns: ['institution_id'];
            isOneToOne: false;
            referencedRelation: 'institutions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'accounts_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'accounts_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      allowance_allocations: {
        Row: {
          allocated_on: string;
          amount_cents: number;
          archived_at: string | null;
          created_at: string;
          created_by: string;
          id: string;
          investment_movement_id: string;
          reserve_id: string;
          updated_at: string;
          updated_by: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          allocated_on: string;
          amount_cents: number;
          archived_at?: string | null;
          created_at: string;
          created_by: string;
          id: string;
          investment_movement_id: string;
          reserve_id: string;
          updated_at: string;
          updated_by: string;
          user_id: string;
        };
        Update: {
          allocated_on?: string;
          amount_cents?: number;
          archived_at?: string | null;
          created_at?: string;
          created_by?: string;
          id?: string;
          investment_movement_id?: string;
          reserve_id?: string;
          updated_at?: string;
          updated_by?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'allowance_allocations_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'allowance_allocations_investment_movement_id_fkey';
            columns: ['investment_movement_id'];
            isOneToOne: false;
            referencedRelation: 'investment_movements';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'allowance_allocations_reserve_id_fkey';
            columns: ['reserve_id'];
            isOneToOne: false;
            referencedRelation: 'reserves';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'allowance_allocations_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'allowance_allocations_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      allowances: {
        Row: {
          amount_cents: number;
          created_at: string;
          created_by: string;
          id: string;
          kind: Database['public']['Enums']['allowance_kind'];
          updated_at: string;
          updated_by: string;
          user_id: string;
          valid_from: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          created_at: string;
          created_by: string;
          id: string;
          kind: Database['public']['Enums']['allowance_kind'];
          updated_at: string;
          updated_by: string;
          user_id: string;
          valid_from: string;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          created_by?: string;
          id?: string;
          kind?: Database['public']['Enums']['allowance_kind'];
          updated_at?: string;
          updated_by?: string;
          user_id?: string;
          valid_from?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'allowances_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'allowances_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'allowances_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      attachments: {
        Row: {
          archived_at: string | null;
          created_at: string;
          created_by: string;
          file_name: string;
          id: string;
          mime_type: string;
          size_bytes: number;
          storage_path: string;
          transaction_id: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at: string;
          created_by: string;
          file_name: string;
          id: string;
          mime_type: string;
          size_bytes: number;
          storage_path: string;
          transaction_id: string;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string;
          file_name?: string;
          id?: string;
          mime_type?: string;
          size_bytes?: number;
          storage_path?: string;
          transaction_id?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'attachments_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attachments_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attachments_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      audit_logs: {
        Row: {
          id: number;
          new_data: Json | null;
          occurred_at: string;
          old_data: Json | null;
          operation: string;
          record_id: string;
          table_name: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: never;
          new_data?: Json | null;
          occurred_at: string;
          old_data?: Json | null;
          operation: string;
          record_id: string;
          table_name: string;
          user_id?: string | null;
        };
        Update: {
          id?: never;
          new_data?: Json | null;
          occurred_at?: string;
          old_data?: Json | null;
          operation?: string;
          record_id?: string;
          table_name?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_logs_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      budget_lines: {
        Row: {
          amount_cents: number | null;
          category_id: string;
          created_at: string;
          created_by: string;
          emergency_amount_cents: number | null;
          id: string;
          updated_at: string;
          updated_by: string;
          valid_from: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents?: number | null;
          category_id: string;
          created_at: string;
          created_by: string;
          emergency_amount_cents?: number | null;
          id: string;
          updated_at: string;
          updated_by: string;
          valid_from: string;
        };
        Update: {
          amount_cents?: number | null;
          category_id?: string;
          created_at?: string;
          created_by?: string;
          emergency_amount_cents?: number | null;
          id?: string;
          updated_at?: string;
          updated_by?: string;
          valid_from?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'budget_lines_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'budget_lines_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'budget_lines_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      budget_month_overrides: {
        Row: {
          amount_cents: number;
          category_id: string;
          created_at: string;
          created_by: string;
          emergency_amount_cents: number;
          id: string;
          reference_month: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          category_id: string;
          created_at: string;
          created_by: string;
          emergency_amount_cents: number;
          id: string;
          reference_month: string;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          amount_cents?: number;
          category_id?: string;
          created_at?: string;
          created_by?: string;
          emergency_amount_cents?: number;
          id?: string;
          reference_month?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'budget_month_overrides_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'budget_month_overrides_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'budget_month_overrides_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      budget_months: {
        Row: {
          created_at: string;
          created_by: string;
          id: string;
          mode: Database['public']['Enums']['budget_mode'];
          reference_month: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          created_at: string;
          created_by: string;
          id: string;
          mode?: Database['public']['Enums']['budget_mode'];
          reference_month: string;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          mode?: Database['public']['Enums']['budget_mode'];
          reference_month?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'budget_months_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'budget_months_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      categories: {
        Row: {
          archived_at: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: Database['public']['Enums']['category_kind'];
          name: string;
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at: string;
          created_by?: string | null;
          id: string;
          kind: Database['public']['Enums']['category_kind'];
          name: string;
          sort_order?: number;
          updated_at: string;
          updated_by?: string | null;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: Database['public']['Enums']['category_kind'];
          name?: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'categories_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'categories_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      commitment_amounts: {
        Row: {
          amount_cents: number;
          commitment_id: string;
          created_at: string;
          created_by: string;
          id: string;
          updated_at: string;
          updated_by: string;
          valid_from: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          commitment_id: string;
          created_at: string;
          created_by: string;
          id: string;
          updated_at: string;
          updated_by: string;
          valid_from: string;
        };
        Update: {
          amount_cents?: number;
          commitment_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          updated_at?: string;
          updated_by?: string;
          valid_from?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'commitment_amounts_commitment_id_fkey';
            columns: ['commitment_id'];
            isOneToOne: false;
            referencedRelation: 'commitments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commitment_amounts_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commitment_amounts_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      commitment_occurrences: {
        Row: {
          commitment_id: string;
          created_at: string;
          created_by: string;
          due_date: string;
          expected_amount_cents: number | null;
          id: string;
          is_amount_manual: boolean;
          notes: string | null;
          reference_month: string;
          status: Database['public']['Enums']['occurrence_status'];
          transaction_id: string | null;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          commitment_id: string;
          created_at: string;
          created_by: string;
          due_date: string;
          expected_amount_cents?: number | null;
          id: string;
          is_amount_manual?: boolean;
          notes?: string | null;
          reference_month: string;
          status?: Database['public']['Enums']['occurrence_status'];
          transaction_id?: string | null;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          commitment_id?: string;
          created_at?: string;
          created_by?: string;
          due_date?: string;
          expected_amount_cents?: number | null;
          id?: string;
          is_amount_manual?: boolean;
          notes?: string | null;
          reference_month?: string;
          status?: Database['public']['Enums']['occurrence_status'];
          transaction_id?: string | null;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'commitment_occurrences_commitment_id_fkey';
            columns: ['commitment_id'];
            isOneToOne: false;
            referencedRelation: 'commitments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commitment_occurrences_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commitment_occurrences_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: true;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commitment_occurrences_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      commitments: {
        Row: {
          amount_type: Database['public']['Enums']['commitment_amount_type'];
          archived_at: string | null;
          created_at: string;
          created_by: string;
          default_account_id: string | null;
          due_day: number;
          id: string;
          is_essential: boolean;
          kind: Database['public']['Enums']['category_kind'];
          name: string;
          payer_id: string | null;
          payment_method: Database['public']['Enums']['payment_method'] | null;
          recurrence: Database['public']['Enums']['commitment_recurrence'];
          reminder_days_before: number;
          start_month: string;
          subcategory_id: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          amount_type: Database['public']['Enums']['commitment_amount_type'];
          archived_at?: string | null;
          created_at: string;
          created_by: string;
          default_account_id?: string | null;
          due_day: number;
          id: string;
          is_essential?: boolean;
          kind: Database['public']['Enums']['category_kind'];
          name: string;
          payer_id?: string | null;
          payment_method?: Database['public']['Enums']['payment_method'] | null;
          recurrence?: Database['public']['Enums']['commitment_recurrence'];
          reminder_days_before?: number;
          start_month: string;
          subcategory_id: string;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          amount_type?: Database['public']['Enums']['commitment_amount_type'];
          archived_at?: string | null;
          created_at?: string;
          created_by?: string;
          default_account_id?: string | null;
          due_day?: number;
          id?: string;
          is_essential?: boolean;
          kind?: Database['public']['Enums']['category_kind'];
          name?: string;
          payer_id?: string | null;
          payment_method?: Database['public']['Enums']['payment_method'] | null;
          recurrence?: Database['public']['Enums']['commitment_recurrence'];
          reminder_days_before?: number;
          start_month?: string;
          subcategory_id?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'commitments_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commitments_default_account_id_fkey';
            columns: ['default_account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commitments_payer_id_fkey';
            columns: ['payer_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commitments_subcategory_id_fkey';
            columns: ['subcategory_id'];
            isOneToOne: false;
            referencedRelation: 'subcategories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'commitments_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      financing_contracts: {
        Row: {
          account_id: string;
          annual_rate_bp: number;
          contract_date: string;
          created_at: string;
          created_by: string;
          first_due_date: string;
          first_installment_number: number;
          id: string;
          initial_balance_cents: number;
          principal_cents: number;
          system: Database['public']['Enums']['financing_system'];
          term_months: number;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          annual_rate_bp: number;
          contract_date: string;
          created_at: string;
          created_by: string;
          first_due_date: string;
          first_installment_number?: number;
          id: string;
          initial_balance_cents: number;
          principal_cents: number;
          system?: Database['public']['Enums']['financing_system'];
          term_months: number;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          account_id?: string;
          annual_rate_bp?: number;
          contract_date?: string;
          created_at?: string;
          created_by?: string;
          first_due_date?: string;
          first_installment_number?: number;
          id?: string;
          initial_balance_cents?: number;
          principal_cents?: number;
          system?: Database['public']['Enums']['financing_system'];
          term_months?: number;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'financing_contracts_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: true;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'financing_contracts_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'financing_contracts_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      financing_installments: {
        Row: {
          amortization_cents: number;
          contract_id: string;
          created_at: string;
          created_by: string;
          due_date: string;
          fees_cents: number;
          id: string;
          insurance_cents: number;
          interest_cents: number;
          number: number;
          paid_on: string | null;
          total_cents: number;
          transaction_id: string | null;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          amortization_cents: number;
          contract_id: string;
          created_at: string;
          created_by: string;
          due_date: string;
          fees_cents: number;
          id: string;
          insurance_cents: number;
          interest_cents: number;
          number: number;
          paid_on?: string | null;
          total_cents: number;
          transaction_id?: string | null;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          amortization_cents?: number;
          contract_id?: string;
          created_at?: string;
          created_by?: string;
          due_date?: string;
          fees_cents?: number;
          id?: string;
          insurance_cents?: number;
          interest_cents?: number;
          number?: number;
          paid_on?: string | null;
          total_cents?: number;
          transaction_id?: string | null;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'financing_installments_contract_id_fkey';
            columns: ['contract_id'];
            isOneToOne: false;
            referencedRelation: 'financing_contracts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'financing_installments_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'financing_installments_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'financing_installments_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      financing_prepayments: {
        Row: {
          amount_cents: number;
          archived_at: string | null;
          contract_id: string;
          created_at: string;
          created_by: string;
          id: string;
          mode: Database['public']['Enums']['financing_prepayment_mode'];
          prepaid_on: string;
          reported_balance_cents: number | null;
          transfer_id: string | null;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          archived_at?: string | null;
          contract_id: string;
          created_at: string;
          created_by: string;
          id: string;
          mode: Database['public']['Enums']['financing_prepayment_mode'];
          prepaid_on: string;
          reported_balance_cents?: number | null;
          transfer_id?: string | null;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          amount_cents?: number;
          archived_at?: string | null;
          contract_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          mode?: Database['public']['Enums']['financing_prepayment_mode'];
          prepaid_on?: string;
          reported_balance_cents?: number | null;
          transfer_id?: string | null;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'financing_prepayments_contract_id_fkey';
            columns: ['contract_id'];
            isOneToOne: false;
            referencedRelation: 'financing_contracts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'financing_prepayments_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'financing_prepayments_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      institutions: {
        Row: {
          archived_at: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at: string;
          created_by?: string | null;
          id: string;
          name: string;
          updated_at: string;
          updated_by?: string | null;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'institutions_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'institutions_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      investment_movements: {
        Row: {
          account_id: string;
          archived_at: string | null;
          created_at: string;
          created_by: string;
          description: string | null;
          gross_cents: number;
          id: string;
          income_tax_cents: number;
          iof_cents: number;
          kind: Database['public']['Enums']['investment_movement_kind'];
          movement_date: string;
          net_cents: number | null;
          transfer_id: string | null;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          archived_at?: string | null;
          created_at: string;
          created_by: string;
          description?: string | null;
          gross_cents: number;
          id: string;
          income_tax_cents?: number;
          iof_cents?: number;
          kind: Database['public']['Enums']['investment_movement_kind'];
          movement_date: string;
          net_cents?: never;
          transfer_id?: string | null;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          account_id?: string;
          archived_at?: string | null;
          created_at?: string;
          created_by?: string;
          description?: string | null;
          gross_cents?: number;
          id?: string;
          income_tax_cents?: number;
          iof_cents?: number;
          kind?: Database['public']['Enums']['investment_movement_kind'];
          movement_date?: string;
          net_cents?: never;
          transfer_id?: string | null;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'investment_movements_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'investment_movements_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'investment_movements_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      investment_snapshots: {
        Row: {
          account_id: string;
          balance_cents: number;
          created_at: string;
          created_by: string;
          id: string;
          snapshot_date: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          balance_cents: number;
          created_at: string;
          created_by: string;
          id: string;
          snapshot_date: string;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          account_id?: string;
          balance_cents?: number;
          created_at?: string;
          created_by?: string;
          id?: string;
          snapshot_date?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'investment_snapshots_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'investment_snapshots_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'investment_snapshots_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      login_attempts: {
        Row: {
          attempted_at: string;
          email: string;
          id: string;
          ip: unknown;
          succeeded: boolean | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempted_at: string;
          email: string;
          id: string;
          ip: unknown;
          succeeded?: boolean | null;
          user_id?: string | null;
        };
        Update: {
          attempted_at?: string;
          email?: string;
          id?: string;
          ip?: unknown;
          succeeded?: boolean | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'login_attempts_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      notification_preferences: {
        Row: {
          created_at: string;
          created_by: string;
          email: boolean;
          id: string;
          type: Database['public']['Enums']['notification_type'];
          updated_at: string;
          updated_by: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at: string;
          created_by: string;
          email: boolean;
          id: string;
          type: Database['public']['Enums']['notification_type'];
          updated_at: string;
          updated_by: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          email?: boolean;
          id?: string;
          type?: Database['public']['Enums']['notification_type'];
          updated_at?: string;
          updated_by?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notification_preferences_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notification_preferences_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notification_preferences_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          body: string;
          created_at: string;
          emailed_at: string | null;
          id: string;
          link: string;
          read_at: string | null;
          reference_key: string;
          resolved_at: string | null;
          title: string;
          type: Database['public']['Enums']['notification_type'];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at: string;
          emailed_at?: string | null;
          id: string;
          link: string;
          read_at?: string | null;
          reference_key: string;
          resolved_at?: string | null;
          title: string;
          type: Database['public']['Enums']['notification_type'];
          user_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          emailed_at?: string | null;
          id?: string;
          link?: string;
          read_at?: string | null;
          reference_key?: string;
          resolved_at?: string | null;
          title?: string;
          type?: Database['public']['Enums']['notification_type'];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      occurrence_dismissals: {
        Row: {
          created_at: string;
          created_by: string;
          dismissed_at: string;
          id: string;
          occurrence_id: string;
          transaction_id: string;
          updated_at: string;
          updated_by: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at: string;
          created_by: string;
          dismissed_at: string;
          id: string;
          occurrence_id: string;
          transaction_id: string;
          updated_at: string;
          updated_by: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          dismissed_at?: string;
          id?: string;
          occurrence_id?: string;
          transaction_id?: string;
          updated_at?: string;
          updated_by?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'occurrence_dismissals_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'occurrence_dismissals_occurrence_id_fkey';
            columns: ['occurrence_id'];
            isOneToOne: false;
            referencedRelation: 'commitment_occurrences';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'occurrence_dismissals_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'occurrence_dismissals_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'occurrence_dismissals_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      password_reset_tokens: {
        Row: {
          created_at: string;
          created_by: string;
          expires_at: string;
          hashed_token: string;
          id: string;
          updated_at: string;
          updated_by: string;
          used_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at: string;
          created_by: string;
          expires_at: string;
          hashed_token: string;
          id: string;
          updated_at: string;
          updated_by: string;
          used_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          expires_at?: string;
          hashed_token?: string;
          id?: string;
          updated_at?: string;
          updated_by?: string;
          used_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'password_reset_tokens_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'password_reset_tokens_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'password_reset_tokens_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      people: {
        Row: {
          archived_at: string | null;
          created_at: string;
          created_by: string;
          id: string;
          name: string;
          notes: string | null;
          pix_key: string | null;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at: string;
          created_by: string;
          id: string;
          name: string;
          notes?: string | null;
          pix_key?: string | null;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string;
          id?: string;
          name?: string;
          notes?: string | null;
          pix_key?: string | null;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'people_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'people_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      refresh_tokens: {
        Row: {
          created_at: string;
          created_by: string;
          expires_at: string;
          hashed_token: string;
          id: string;
          replaced_by: string | null;
          revoked_at: string | null;
          updated_at: string;
          updated_by: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at: string;
          created_by: string;
          expires_at: string;
          hashed_token: string;
          id: string;
          replaced_by?: string | null;
          revoked_at?: string | null;
          updated_at: string;
          updated_by: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          expires_at?: string;
          hashed_token?: string;
          id?: string;
          replaced_by?: string | null;
          revoked_at?: string | null;
          updated_at?: string;
          updated_by?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'refresh_tokens_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refresh_tokens_replaced_by_fkey';
            columns: ['replaced_by'];
            isOneToOne: false;
            referencedRelation: 'refresh_tokens';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refresh_tokens_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refresh_tokens_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      refund_links: {
        Row: {
          amount_cents: number;
          created_at: string;
          created_by: string;
          id: string;
          income_subcategory_id: string | null;
          kind: Database['public']['Enums']['refund_link_kind'];
          person_id: string | null;
          refund_transaction_id: string;
          split_share_id: string | null;
          transaction_item_id: string | null;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          created_at: string;
          created_by: string;
          id: string;
          income_subcategory_id?: string | null;
          kind: Database['public']['Enums']['refund_link_kind'];
          person_id?: string | null;
          refund_transaction_id: string;
          split_share_id?: string | null;
          transaction_item_id?: string | null;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          created_by?: string;
          id?: string;
          income_subcategory_id?: string | null;
          kind?: Database['public']['Enums']['refund_link_kind'];
          person_id?: string | null;
          refund_transaction_id?: string;
          split_share_id?: string | null;
          transaction_item_id?: string | null;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'refund_links_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_links_income_subcategory_id_fkey';
            columns: ['income_subcategory_id'];
            isOneToOne: false;
            referencedRelation: 'subcategories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_links_person_id_fkey';
            columns: ['person_id'];
            isOneToOne: false;
            referencedRelation: 'people';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_links_refund_transaction_id_fkey';
            columns: ['refund_transaction_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_links_split_share_id_fkey';
            columns: ['split_share_id'];
            isOneToOne: false;
            referencedRelation: 'split_shares';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_links_transaction_item_id_fkey';
            columns: ['transaction_item_id'];
            isOneToOne: false;
            referencedRelation: 'transaction_items';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_links_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      refund_write_offs: {
        Row: {
          amount_cents: number;
          archived_at: string | null;
          created_at: string;
          created_by: string;
          id: string;
          reason: string | null;
          reference_month: string;
          split_share_id: string;
          subcategory_id: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          archived_at?: string | null;
          created_at: string;
          created_by: string;
          id: string;
          reason?: string | null;
          reference_month: string;
          split_share_id: string;
          subcategory_id: string;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          amount_cents?: number;
          archived_at?: string | null;
          created_at?: string;
          created_by?: string;
          id?: string;
          reason?: string | null;
          reference_month?: string;
          split_share_id?: string;
          subcategory_id?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'refund_write_offs_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_write_offs_split_share_id_fkey';
            columns: ['split_share_id'];
            isOneToOne: false;
            referencedRelation: 'split_shares';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_write_offs_subcategory_id_fkey';
            columns: ['subcategory_id'];
            isOneToOne: false;
            referencedRelation: 'subcategories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'refund_write_offs_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      reserve_accounts: {
        Row: {
          account_id: string;
          created_at: string;
          created_by: string;
          id: string;
          reserve_id: string;
          share_kind: Database['public']['Enums']['reserve_share_kind'];
          share_value: number | null;
          updated_at: string;
          updated_by: string;
          valid_from: string;
          valid_to: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          created_at: string;
          created_by: string;
          id: string;
          reserve_id: string;
          share_kind: Database['public']['Enums']['reserve_share_kind'];
          share_value?: number | null;
          updated_at: string;
          updated_by: string;
          valid_from: string;
          valid_to?: string | null;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          reserve_id?: string;
          share_kind?: Database['public']['Enums']['reserve_share_kind'];
          share_value?: number | null;
          updated_at?: string;
          updated_by?: string;
          valid_from?: string;
          valid_to?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'reserve_accounts_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reserve_accounts_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reserve_accounts_reserve_id_fkey';
            columns: ['reserve_id'];
            isOneToOne: false;
            referencedRelation: 'reserves';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reserve_accounts_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      reserves: {
        Row: {
          archived_at: string | null;
          created_at: string;
          created_by: string;
          description: string | null;
          id: string;
          name: string;
          priority: number;
          target_cents: number | null;
          target_date: string | null;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at: string;
          created_by: string;
          description?: string | null;
          id: string;
          name: string;
          priority?: number;
          target_cents?: number | null;
          target_date?: string | null;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string;
          description?: string | null;
          id?: string;
          name?: string;
          priority?: number;
          target_cents?: number | null;
          target_date?: string | null;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reserves_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reserves_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      split_shares: {
        Row: {
          created_at: string;
          created_by: string;
          expected_amount_cents: number;
          id: string;
          person_id: string;
          transaction_item_id: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          created_at: string;
          created_by: string;
          expected_amount_cents: number;
          id: string;
          person_id: string;
          transaction_item_id: string;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          expected_amount_cents?: number;
          id?: string;
          person_id?: string;
          transaction_item_id?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'split_shares_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'split_shares_person_id_fkey';
            columns: ['person_id'];
            isOneToOne: false;
            referencedRelation: 'people';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'split_shares_transaction_item_id_fkey';
            columns: ['transaction_item_id'];
            isOneToOne: false;
            referencedRelation: 'transaction_items';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'split_shares_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      subcategories: {
        Row: {
          archived_at: string | null;
          category_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          is_essential: boolean;
          is_private: boolean;
          name: string;
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          category_id: string;
          created_at: string;
          created_by?: string | null;
          id: string;
          is_essential?: boolean;
          is_private?: boolean;
          name: string;
          sort_order?: number;
          updated_at: string;
          updated_by?: string | null;
        };
        Update: {
          archived_at?: string | null;
          category_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_essential?: boolean;
          is_private?: boolean;
          name?: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'subcategories_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'subcategories_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'subcategories_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      transaction_items: {
        Row: {
          amount_cents: number;
          created_at: string;
          created_by: string;
          id: string;
          notes: string | null;
          subcategory_id: string;
          transaction_id: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          created_at: string;
          created_by: string;
          id: string;
          notes?: string | null;
          subcategory_id: string;
          transaction_id: string;
          updated_at: string;
          updated_by: string;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          created_by?: string;
          id?: string;
          notes?: string | null;
          subcategory_id?: string;
          transaction_id?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'transaction_items_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transaction_items_subcategory_id_fkey';
            columns: ['subcategory_id'];
            isOneToOne: false;
            referencedRelation: 'subcategories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transaction_items_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transaction_items_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      transactions: {
        Row: {
          account_id: string;
          amount_cents: number;
          archived_at: string | null;
          bill_month: string | null;
          created_at: string;
          created_by: string;
          description: string;
          id: string;
          installment_count: number | null;
          installment_group_id: string | null;
          installment_number: number | null;
          purchase_date: string | null;
          reference_month: string;
          transaction_date: string;
          transfer_id: string | null;
          type: Database['public']['Enums']['transaction_type'];
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          amount_cents: number;
          archived_at?: string | null;
          bill_month?: string | null;
          created_at: string;
          created_by: string;
          description: string;
          id: string;
          installment_count?: number | null;
          installment_group_id?: string | null;
          installment_number?: number | null;
          purchase_date?: string | null;
          reference_month: string;
          transaction_date: string;
          transfer_id?: string | null;
          type: Database['public']['Enums']['transaction_type'];
          updated_at: string;
          updated_by: string;
        };
        Update: {
          account_id?: string;
          amount_cents?: number;
          archived_at?: string | null;
          bill_month?: string | null;
          created_at?: string;
          created_by?: string;
          description?: string;
          id?: string;
          installment_count?: number | null;
          installment_group_id?: string | null;
          installment_number?: number | null;
          purchase_date?: string | null;
          reference_month?: string;
          transaction_date?: string;
          transfer_id?: string | null;
          type?: Database['public']['Enums']['transaction_type'];
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'transactions_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      users: {
        Row: {
          archived_at: string | null;
          card_competence: Database['public']['Enums']['card_competence'];
          created_at: string;
          created_by: string | null;
          email: string;
          hashed_password: string;
          id: string;
          name: string;
          theme_dark: string;
          theme_fixed: string;
          theme_light: string;
          theme_mode: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          card_competence?: Database['public']['Enums']['card_competence'];
          created_at: string;
          created_by?: string | null;
          email: string;
          hashed_password: string;
          id: string;
          name: string;
          theme_dark?: string;
          theme_fixed?: string;
          theme_light?: string;
          theme_mode?: string;
          updated_at: string;
          updated_by?: string | null;
        };
        Update: {
          archived_at?: string | null;
          card_competence?: Database['public']['Enums']['card_competence'];
          created_at?: string;
          created_by?: string | null;
          email?: string;
          hashed_password?: string;
          id?: string;
          name?: string;
          theme_dark?: string;
          theme_fixed?: string;
          theme_light?: string;
          theme_mode?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'users_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'users_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      archive_financing_prepayment: {
        Args: { p_at: string; p_by: string; p_id: string };
        Returns: undefined;
      };
      archive_investment_movement: {
        Args: { p_at: string; p_by: string; p_id: string };
        Returns: undefined;
      };
      complete_login_attempt: {
        Args: { p_id: string; p_succeeded: boolean; p_user_id?: string };
        Returns: undefined;
      };
      complete_password_reset: {
        Args: { p_hashed_password: string; p_now: string; p_token_id: string; p_user_id: string };
        Returns: undefined;
      };
      create_financing_prepayment: {
        Args: { p_incoming: Json; p_outgoing: Json; p_prepayment: Json };
        Returns: string;
      };
      create_investment_movement: {
        Args: { p_incoming?: Json; p_movement: Json; p_outgoing?: Json };
        Returns: string;
      };
      create_transaction_with_items: {
        Args: { p_items: Json; p_transaction: Json };
        Returns: string;
      };
      create_transfer: { Args: { p_incoming: Json; p_outgoing: Json }; Returns: string };
      ensure_commitment_occurrences: {
        Args: { p_audit: Json; p_from_month: string; p_to_month: string };
        Returns: number;
      };
      financing_balance_at: { Args: { p_contract_id: string; p_date: string }; Returns: number };
      find_occurrence_suggestions: {
        Args: { p_viewer_id: string };
        Returns: {
          occurrence_id: string;
          transaction_id: string;
        }[];
      };
      find_refund_purchases: {
        Args: { p_refund_id: string; p_viewer_id: string };
        Returns: {
          couple_amount_cents: number;
          description: string;
          refunded_amount_cents: number;
          subcategory_name: string;
          transaction_amount_cents: number;
          transaction_date: string;
          transaction_id: string;
          transaction_item_id: string;
        }[];
      };
      get_account_balances: {
        Args: Record<PropertyKey, never>;
        Returns: {
          account_id: string;
          balance_cents: number;
        }[];
      };
      get_allowance_spending: {
        Args: { p_from_month: string; p_to_month: string };
        Returns: {
          owner_id: string;
          reference_month: string;
          subcategory_id: string;
          subcategory_name: string;
          total_cents: number;
        }[];
      };
      get_card_months: {
        Args: { p_account_id: string };
        Returns: {
          charges_cents: number;
          payments_cents: number;
          reference_month: string;
        }[];
      };
      get_investment_months: {
        Args: { p_from: string; p_to: string };
        Returns: {
          account_id: string;
          adjustments_cents: number;
          deposits_cents: number;
          end_cents: number;
          end_snapshot_date: string;
          income_tax_cents: number;
          iof_cents: number;
          reference_month: string;
          start_cents: number;
          withdrawals_cents: number;
        }[];
      };
      get_month_receivables: {
        Args: { p_reference_month: string };
        Returns: {
          month_open_cents: number;
          overdue_open_cents: number;
        }[];
      };
      get_month_totals: {
        Args: { p_reference_month: string };
        Returns: {
          category_id: string;
          category_name: string;
          category_order: number;
          is_benefit: boolean;
          is_private: boolean;
          kind: Database['public']['Enums']['category_kind'];
          owner_id: string;
          subcategory_id: string;
          subcategory_name: string;
          subcategory_order: number;
          total_cents: number;
        }[];
      };
      get_open_shares: {
        Args: { p_person_id: string };
        Returns: {
          description: string;
          expected_amount_cents: number;
          person_id: string;
          received_amount_cents: number;
          split_share_id: string;
          subcategory_id: string;
          subcategory_name: string;
          transaction_date: string;
          transaction_id: string;
          transaction_item_id: string;
          written_off_amount_cents: number;
        }[];
      };
      get_receivables: {
        Args: Record<PropertyKey, never>;
        Returns: {
          credit_amount_cents: number;
          expected_amount_cents: number;
          person_id: string;
          received_amount_cents: number;
          written_off_amount_cents: number;
        }[];
      };
      get_record_history: {
        Args: { p_limit?: number; p_targets: Json };
        Returns: {
          id: number;
          new_data: Json;
          occurred_at: string;
          old_data: Json;
          operation: string;
          record_id: string;
          table_name: string;
          user_id: string;
        }[];
      };
      get_report_totals: {
        Args: { p_from: string; p_to: string };
        Returns: {
          account_id: string;
          category_id: string;
          category_name: string;
          category_order: number;
          is_benefit: boolean;
          is_private: boolean;
          kind: Database['public']['Enums']['category_kind'];
          owner_id: string;
          reference_month: string;
          subcategory_id: string;
          subcategory_name: string;
          subcategory_order: number;
          total_cents: number;
        }[];
      };
      get_reserve_months: {
        Args: { p_from: string; p_to: string };
        Returns: {
          balance_cents: number;
          reference_month: string;
          reserve_id: string;
        }[];
      };
      investment_balance_at: { Args: { p_account_id: string; p_date: string }; Returns: number };
      issue_refresh_token: {
        Args: {
          p_expected_hashed_password?: string;
          p_expires_at: string;
          p_hashed_token: string;
          p_id: string;
          p_now: string;
          p_reuse_grace_seconds?: number;
          p_rotate_from?: string;
          p_user_id: string;
        };
        Returns: string;
      };
      list_transactions: {
        Args: { p_filters: Json; p_limit: number; p_page: number; p_viewer_id: string };
        Returns: Json;
      };
      reclassify_subcategory_items: {
        Args: {
          p_from: string;
          p_owner_id: string;
          p_to: string;
          p_updated_at: string;
          p_updated_by: string;
        };
        Returns: number;
      };
      reserve_balances_at: {
        Args: { p_date: string };
        Returns: {
          balance_cents: number;
          reserve_id: string;
        }[];
      };
      reserve_login_attempt: {
        Args: {
          p_at: string;
          p_email: string;
          p_id: string;
          p_ip: unknown;
          p_max_email_failures: number;
          p_max_ip_failures: number;
          p_since: string;
        };
        Returns: boolean;
      };
      save_refund_links: {
        Args: { p_audit: Json; p_expected_updated_at: string; p_links: Json; p_refund_id: string };
        Returns: boolean;
      };
      set_card_competence: {
        Args: {
          p_at: string;
          p_mode: Database['public']['Enums']['card_competence'];
          p_user_id: string;
        };
        Returns: undefined;
      };
      start_password_reset: {
        Args: {
          p_expires_at: string;
          p_hashed_token: string;
          p_id: string;
          p_max_per_day: number;
          p_max_per_hour: number;
          p_now: string;
          p_user_id: string;
        };
        Returns: boolean;
      };
      update_transaction_with_items: {
        Args: { p_expected_updated_at: string; p_items: Json; p_transaction: Json };
        Returns: boolean;
      };
      update_transfer: {
        Args: { p_expected_updated_at: string; p_incoming: Json; p_outgoing: Json };
        Returns: boolean;
      };
    };
    Enums: {
      account_type: 'checking' | 'credit_card' | 'investment' | 'benefit' | 'financing';
      allowance_kind: 'basic' | 'extra';
      budget_mode: 'normal' | 'emergency';
      card_competence: 'due_month' | 'month_before_due';
      category_kind: 'expense' | 'income';
      commitment_amount_type: 'fixed' | 'estimated' | 'monthly_input';
      commitment_recurrence: 'monthly';
      financing_prepayment_mode: 'reduce_term' | 'reduce_installment';
      financing_system: 'sac';
      investment_movement_kind: 'deposit' | 'withdrawal' | 'adjustment';
      notification_type:
        | 'commitment_due_soon'
        | 'commitment_overdue'
        | 'commitment_input_needed'
        | 'card_bill_due_soon'
        | 'review_pending'
        | 'investment_snapshot_missing';
      occurrence_status: 'expected' | 'settled' | 'skipped';
      payment_method: 'boleto' | 'pix' | 'card' | 'auto_debit' | 'other';
      refund_link_kind: 'share' | 'item' | 'credit' | 'income';
      reserve_share_kind: 'full' | 'amount' | 'percent';
      transaction_type:
        | 'expense'
        | 'income'
        | 'transfer'
        | 'adjustment'
        | 'card_bill_payment'
        | 'investment_deposit'
        | 'investment_withdrawal'
        | 'refund';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      account_type: ['checking', 'credit_card', 'investment', 'benefit', 'financing'],
      allowance_kind: ['basic', 'extra'],
      budget_mode: ['normal', 'emergency'],
      card_competence: ['due_month', 'month_before_due'],
      category_kind: ['expense', 'income'],
      commitment_amount_type: ['fixed', 'estimated', 'monthly_input'],
      commitment_recurrence: ['monthly'],
      financing_prepayment_mode: ['reduce_term', 'reduce_installment'],
      financing_system: ['sac'],
      investment_movement_kind: ['deposit', 'withdrawal', 'adjustment'],
      notification_type: [
        'commitment_due_soon',
        'commitment_overdue',
        'commitment_input_needed',
        'card_bill_due_soon',
        'review_pending',
        'investment_snapshot_missing',
      ],
      occurrence_status: ['expected', 'settled', 'skipped'],
      payment_method: ['boleto', 'pix', 'card', 'auto_debit', 'other'],
      refund_link_kind: ['share', 'item', 'credit', 'income'],
      reserve_share_kind: ['full', 'amount', 'percent'],
      transaction_type: [
        'expense',
        'income',
        'transfer',
        'adjustment',
        'card_bill_payment',
        'investment_deposit',
        'investment_withdrawal',
        'refund',
      ],
    },
  },
} as const;
