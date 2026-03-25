use anchor_lang::prelude::*;
use anchor_spl::token::{self, Burn, Mint, MintTo, Token, TokenAccount, Transfer};

declare_id!("9feSC4kjBJ877cRLiEPoLJo6huGuTAji9ktymnStgHDv");

// ───────────────────────────────────────────────
//  CONSTANTES DEL BONO
// ───────────────────────────────────────────────
pub const EUROCOIN_DECIMALS: u8 = 6;
pub const BOND_DECIMALS: u8 = 0; // bonos enteros únicamente
pub const EUROCOIN_MULTIPLIER: u64 = 1_000_000; // 10^6

/// Nominal: 1 000 EuroCoin
pub const NOMINAL_VALUE: u64 = 1_000;
/// Cupón: 4,00% → 400 puntos básicos
pub const COUPON_RATE_BPS: u16 = 400;
/// Prima de reembolso: 7,00% → 700 puntos básicos
pub const REDEMPTION_RATE_BPS: u16 = 700;
pub const NUM_COUPONS: usize = 4;

// Timestamps Unix UTC
/// 2025-04-21 00:00:00 UTC
pub const EMISSION_DATE: i64 = 1_745_193_600;
/// Fechas de pago de cupón (21 de abril de cada año)
pub const COUPON_DATES: [i64; 4] = [
    1_776_729_600, // 2026-04-21
    1_808_265_600, // 2027-04-21
    1_839_888_000, // 2028-04-21
    1_871_424_000, // 2029-04-21
];
/// 2029-04-21 00:00:00 UTC
pub const MATURITY_DATE: i64 = 1_871_424_000;

// Tamaños de cuenta
pub const BOND_CONFIG_SPACE: usize = 8   // discriminator
    + 32  // authority
    + 32  // eurocoin_mint
    + 32  // bond_mint
    + 32  // treasury
    + 8   // nominal_value
    + 2   // coupon_rate_bps
    + 2   // redemption_rate_bps
    + 8   // emission_date
    + 8   // maturity_date
    + 32  // coupon_dates [i64; 4]
    + 8   // total_bonds_issued
    + 8   // total_eurocoin_raised
    + 1   // skip_time_checks
    + 1   // bump
    + 1   // eurocoin_mint_bump
    + 1   // bond_mint_bump
    + 1;  // treasury_bump

pub const COUPON_CLAIM_SPACE: usize = 8   // discriminator
    + 32  // investor
    + 32  // bond_config
    + 1   // coupon_index
    + 8   // amount_claimed
    + 1;  // bump

pub const REDEMPTION_RECORD_SPACE: usize = 8  // discriminator
    + 32  // investor
    + 32  // bond_config
    + 8   // bonds_redeemed
    + 8   // amount_received
    + 1;  // bump

// ───────────────────────────────────────────────
//  PROGRAMA
// ───────────────────────────────────────────────
#[program]
pub mod solana_bonos {
    use super::*;

    /// Crea la configuración del bono, los mints de EuroCoin y BonoDeuda,
    /// y la cuenta de tesorería. Solo se llama una vez por el emisor.
    pub fn initialize_bond(
        ctx: Context<InitializeBond>,
        skip_time_checks: bool,
    ) -> Result<()> {
        let cfg = &mut ctx.accounts.bond_config;

        cfg.authority = ctx.accounts.authority.key();
        cfg.eurocoin_mint = ctx.accounts.eurocoin_mint.key();
        cfg.bond_mint = ctx.accounts.bond_mint.key();
        cfg.treasury = ctx.accounts.treasury.key();
        cfg.nominal_value = NOMINAL_VALUE;
        cfg.coupon_rate_bps = COUPON_RATE_BPS;
        cfg.redemption_rate_bps = REDEMPTION_RATE_BPS;
        cfg.emission_date = EMISSION_DATE;
        cfg.maturity_date = MATURITY_DATE;
        cfg.coupon_dates = COUPON_DATES;
        cfg.total_bonds_issued = 0;
        cfg.total_eurocoin_raised = 0;
        cfg.skip_time_checks = skip_time_checks;
        cfg.bump = ctx.bumps.bond_config;
        cfg.eurocoin_mint_bump = ctx.bumps.eurocoin_mint;
        cfg.bond_mint_bump = ctx.bumps.bond_mint;
        cfg.treasury_bump = ctx.bumps.treasury;

        msg!("=== BonoDeuda Inicializado ===");
        msg!("Autoridad     : {}", cfg.authority);
        msg!("EuroCoin Mint : {}", cfg.eurocoin_mint);
        msg!("BonoDeuda Mint: {}", cfg.bond_mint);
        msg!("Tesoreria     : {}", cfg.treasury);
        msg!(
            "Nominal: {} EUR | Cupon: {}bps | Prima: {}bps",
            NOMINAL_VALUE,
            COUPON_RATE_BPS,
            REDEMPTION_RATE_BPS
        );
        msg!("Vencimiento   : 2029-04-21 (ts {})", MATURITY_DATE);

        Ok(())
    }

    /// Acuna EuroCoin hacia cualquier cuenta token (solo el emisor puede llamar esto).
    /// Sirve para distribuir EuroCoin a inversores y financiar la tesoreria.
    pub fn mint_eurocoin(ctx: Context<MintEurocoin>, amount: u64) -> Result<()> {
        require!(amount > 0, BondError::InvalidAmount);

        let bump = ctx.accounts.bond_config.bump;
        let seeds: &[&[u8]] = &[b"bond_config", &[bump]];
        let signer = &[seeds];

        token::mint_to(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                MintTo {
                    mint: ctx.accounts.eurocoin_mint.to_account_info(),
                    to: ctx.accounts.recipient_token_account.to_account_info(),
                    authority: ctx.accounts.bond_config.to_account_info(),
                },
                signer,
            ),
            amount,
        )?;

        msg!(
            "Acunados {} EuroCoin (unidades base) -> {}",
            amount,
            ctx.accounts.recipient_token_account.key()
        );
        Ok(())
    }

    /// El inversor paga `bond_count * nominal` EuroCoin y recibe
    /// `bond_count` tokens BonoDeuda. El pago queda en la tesoreria.
    pub fn buy_bond(ctx: Context<BuyBond>, bond_count: u64) -> Result<()> {
        require!(bond_count > 0, BondError::InvalidAmount);

        let nominal_value = ctx.accounts.bond_config.nominal_value;
        let bump = ctx.accounts.bond_config.bump;

        // Coste total en unidades base de EuroCoin
        let eurocoin_cost = bond_count
            .checked_mul(nominal_value)
            .ok_or(BondError::MathOverflow)?
            .checked_mul(EUROCOIN_MULTIPLIER)
            .ok_or(BondError::MathOverflow)?;

        // 1) Transferir EuroCoin del inversor a la tesoreria
        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.buyer_eurocoin_account.to_account_info(),
                    to: ctx.accounts.treasury.to_account_info(),
                    authority: ctx.accounts.buyer.to_account_info(),
                },
            ),
            eurocoin_cost,
        )?;

        // 2) Acunar tokens BonoDeuda al inversor
        let seeds: &[&[u8]] = &[b"bond_config", &[bump]];
        let signer = &[seeds];

        token::mint_to(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                MintTo {
                    mint: ctx.accounts.bond_mint.to_account_info(),
                    to: ctx.accounts.buyer_bond_account.to_account_info(),
                    authority: ctx.accounts.bond_config.to_account_info(),
                },
                signer,
            ),
            bond_count,
        )?;

        // 3) Actualizar estadisticas
        let cfg = &mut ctx.accounts.bond_config;
        cfg.total_bonds_issued = cfg
            .total_bonds_issued
            .checked_add(bond_count)
            .ok_or(BondError::MathOverflow)?;
        cfg.total_eurocoin_raised = cfg
            .total_eurocoin_raised
            .checked_add(eurocoin_cost)
            .ok_or(BondError::MathOverflow)?;

        msg!(
            "Compra: {} bono(s) por {} EuroCoin (unidades base)",
            bond_count,
            eurocoin_cost
        );
        Ok(())
    }

    /// Cobra el cupon anual `coupon_index` (0-3) proporcional a los bonos
    /// que posee el inversor en el momento de la llamada.
    /// Si `skip_time_checks` es false, verifica que la fecha haya pasado.
    #[allow(unused_variables)]
    pub fn claim_coupon(ctx: Context<ClaimCoupon>, coupon_index: u8) -> Result<()> {
        require!(
            (coupon_index as usize) < NUM_COUPONS,
            BondError::InvalidCouponIndex
        );

        let bonds_owned = ctx.accounts.investor_bond_account.amount;
        require!(bonds_owned > 0, BondError::NoBondsOwned);

        // Verificar fecha si no estamos en modo test
        if !ctx.accounts.bond_config.skip_time_checks {
            let coupon_date = ctx.accounts.bond_config.coupon_dates[coupon_index as usize];
            let now = Clock::get()?.unix_timestamp;
            require!(now >= coupon_date, BondError::CouponNotYetDue);
        }

        // Cupon por bono = nominal * coupon_rate_bps / 10_000 * multiplier
        //                = 1000 * 400 / 10000 * 1_000_000 = 40_000_000 base
        let nominal = ctx.accounts.bond_config.nominal_value;
        let rate_bps = ctx.accounts.bond_config.coupon_rate_bps as u64;
        let bump = ctx.accounts.bond_config.bump;

        let coupon_per_bond = nominal
            .checked_mul(rate_bps)
            .ok_or(BondError::MathOverflow)?
            .checked_div(10_000)
            .ok_or(BondError::MathOverflow)?
            .checked_mul(EUROCOIN_MULTIPLIER)
            .ok_or(BondError::MathOverflow)?;

        let total_coupon = coupon_per_bond
            .checked_mul(bonds_owned)
            .ok_or(BondError::MathOverflow)?;

        // Registrar el cobro. Si la PDA ya existe, Anchor lanza error -> doble cobro imposible.
        let claim = &mut ctx.accounts.coupon_claim;
        claim.investor = ctx.accounts.investor.key();
        claim.bond_config = ctx.accounts.bond_config.key();
        claim.coupon_index = coupon_index;
        claim.amount_claimed = total_coupon;
        claim.bump = ctx.bumps.coupon_claim;

        // Transferir EuroCoin de tesoreria al inversor
        let seeds: &[&[u8]] = &[b"bond_config", &[bump]];
        let signer = &[seeds];

        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.treasury.to_account_info(),
                    to: ctx.accounts.investor_eurocoin_account.to_account_info(),
                    authority: ctx.accounts.bond_config.to_account_info(),
                },
                signer,
            ),
            total_coupon,
        )?;

        msg!(
            "Cupon {} cobrado: {} EuroCoin base ({} bonos x {} base/bono)",
            coupon_index + 1,
            total_coupon,
            bonds_owned,
            coupon_per_bond
        );
        Ok(())
    }

    /// Al vencimiento, quema los tokens BonoDeuda y devuelve al inversor:
    ///   nominal + prima de reembolso (por cada bono).
    /// El cupon final (indice 3) debe cobrarse por separado con `claim_coupon(3)`.
    pub fn redeem_bond(ctx: Context<RedeemBond>) -> Result<()> {
        let bonds_owned = ctx.accounts.investor_bond_account.amount;
        require!(bonds_owned > 0, BondError::NoBondsOwned);

        if !ctx.accounts.bond_config.skip_time_checks {
            let now = Clock::get()?.unix_timestamp;
            require!(
                now >= ctx.accounts.bond_config.maturity_date,
                BondError::BondNotMatured
            );
        }

        let nominal = ctx.accounts.bond_config.nominal_value;
        let redemption_bps = ctx.accounts.bond_config.redemption_rate_bps as u64;
        let bump = ctx.accounts.bond_config.bump;

        // Nominal en unidades base: 1000 * 1_000_000 = 1_000_000_000
        let nominal_base = nominal
            .checked_mul(EUROCOIN_MULTIPLIER)
            .ok_or(BondError::MathOverflow)?;

        // Prima en unidades base: 1000 * 700 / 10000 * 1_000_000 = 70_000_000
        let premium_base = nominal
            .checked_mul(redemption_bps)
            .ok_or(BondError::MathOverflow)?
            .checked_div(10_000)
            .ok_or(BondError::MathOverflow)?
            .checked_mul(EUROCOIN_MULTIPLIER)
            .ok_or(BondError::MathOverflow)?;

        // Total por bono = 1_070_000_000 base (1 070 EuroCoin)
        let per_bond = nominal_base
            .checked_add(premium_base)
            .ok_or(BondError::MathOverflow)?;

        let total_redemption = per_bond
            .checked_mul(bonds_owned)
            .ok_or(BondError::MathOverflow)?;

        // Registrar el reembolso (PDA evita doble reembolso)
        let rec = &mut ctx.accounts.redemption_record;
        rec.investor = ctx.accounts.investor.key();
        rec.bond_config = ctx.accounts.bond_config.key();
        rec.bonds_redeemed = bonds_owned;
        rec.amount_received = total_redemption;
        rec.bump = ctx.bumps.redemption_record;

        // 1) Quemar tokens BonoDeuda
        token::burn(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Burn {
                    mint: ctx.accounts.bond_mint.to_account_info(),
                    from: ctx.accounts.investor_bond_account.to_account_info(),
                    authority: ctx.accounts.investor.to_account_info(),
                },
            ),
            bonds_owned,
        )?;

        // 2) Transferir EuroCoin de tesoreria al inversor
        let seeds: &[&[u8]] = &[b"bond_config", &[bump]];
        let signer = &[seeds];

        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.treasury.to_account_info(),
                    to: ctx.accounts.investor_eurocoin_account.to_account_info(),
                    authority: ctx.accounts.bond_config.to_account_info(),
                },
                signer,
            ),
            total_redemption,
        )?;

        msg!(
            "Reembolso: {} bono(s) -> {} EuroCoin base (nominal {} + prima {} por bono)",
            bonds_owned,
            total_redemption,
            nominal_base,
            premium_base
        );
        Ok(())
    }
}

// ───────────────────────────────────────────────
//  CONTEXTOS DE INSTRUCCION
// ───────────────────────────────────────────────

#[derive(Accounts)]
pub struct InitializeBond<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    /// PDA que almacena toda la configuracion del bono
    #[account(
        init,
        payer = authority,
        space = BOND_CONFIG_SPACE,
        seeds = [b"bond_config"],
        bump
    )]
    pub bond_config: Account<'info, BondConfig>,

    /// Mint de EuroCoin — autoridad: bond_config PDA
    #[account(
        init,
        payer = authority,
        mint::decimals = EUROCOIN_DECIMALS,
        mint::authority = bond_config,
        seeds = [b"eurocoin_mint"],
        bump
    )]
    pub eurocoin_mint: Account<'info, Mint>,

    /// Mint de BonoDeuda — autoridad: bond_config PDA
    #[account(
        init,
        payer = authority,
        mint::decimals = BOND_DECIMALS,
        mint::authority = bond_config,
        seeds = [b"bond_mint"],
        bump
    )]
    pub bond_mint: Account<'info, Mint>,

    /// Cuenta de tesoreria que acumula EuroCoin para pagar cupones y reembolsos
    #[account(
        init,
        payer = authority,
        token::mint = eurocoin_mint,
        token::authority = bond_config,
        seeds = [b"treasury"],
        bump
    )]
    pub treasury: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct MintEurocoin<'info> {
    /// Solo el emisor original puede llamar esta instruccion
    #[account(
        constraint = authority.key() == bond_config.authority @ BondError::Unauthorized
    )]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [b"bond_config"],
        bump = bond_config.bump
    )]
    pub bond_config: Account<'info, BondConfig>,

    #[account(
        mut,
        seeds = [b"eurocoin_mint"],
        bump = bond_config.eurocoin_mint_bump
    )]
    pub eurocoin_mint: Account<'info, Mint>,

    /// Cuenta token destino (ATA del receptor u otra cuenta valida con el mint correcto)
    #[account(
        mut,
        token::mint = eurocoin_mint
    )]
    pub recipient_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct BuyBond<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,

    #[account(
        mut,
        seeds = [b"bond_config"],
        bump = bond_config.bump
    )]
    pub bond_config: Account<'info, BondConfig>,

    #[account(
        mut,
        seeds = [b"eurocoin_mint"],
        bump = bond_config.eurocoin_mint_bump
    )]
    pub eurocoin_mint: Account<'info, Mint>,

    #[account(
        mut,
        seeds = [b"bond_mint"],
        bump = bond_config.bond_mint_bump
    )]
    pub bond_mint: Account<'info, Mint>,

    /// EuroCoin del comprador (debe tener saldo suficiente)
    #[account(
        mut,
        token::mint = eurocoin_mint,
        token::authority = buyer
    )]
    pub buyer_eurocoin_account: Account<'info, TokenAccount>,

    /// Cuenta BonoDeuda del comprador (recibira los tokens)
    #[account(
        mut,
        token::mint = bond_mint
    )]
    pub buyer_bond_account: Account<'info, TokenAccount>,

    /// Tesoreria que recibe el pago en EuroCoin
    #[account(
        mut,
        seeds = [b"treasury"],
        bump = bond_config.treasury_bump
    )]
    pub treasury: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
#[instruction(coupon_index: u8)]
pub struct ClaimCoupon<'info> {
    #[account(mut)]
    pub investor: Signer<'info>,

    #[account(
        seeds = [b"bond_config"],
        bump = bond_config.bump
    )]
    pub bond_config: Account<'info, BondConfig>,

    /// Se crea al cobrar el cupon. Si ya existe → Anchor lanza error (doble cobro imposible).
    #[account(
        init,
        payer = investor,
        space = COUPON_CLAIM_SPACE,
        seeds = [
            b"coupon_claim",
            bond_config.key().as_ref(),
            investor.key().as_ref(),
            &[coupon_index]
        ],
        bump
    )]
    pub coupon_claim: Account<'info, CouponClaim>,

    /// Balance de BonoDeuda del inversor (solo lectura)
    #[account(
        token::mint = bond_config.bond_mint,
        token::authority = investor
    )]
    pub investor_bond_account: Account<'info, TokenAccount>,

    /// Cuenta EuroCoin del inversor (recibira el cupon)
    #[account(
        mut,
        token::mint = bond_config.eurocoin_mint
    )]
    pub investor_eurocoin_account: Account<'info, TokenAccount>,

    /// Tesoreria que paga el cupon
    #[account(
        mut,
        seeds = [b"treasury"],
        bump = bond_config.treasury_bump
    )]
    pub treasury: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RedeemBond<'info> {
    #[account(mut)]
    pub investor: Signer<'info>,

    #[account(
        seeds = [b"bond_config"],
        bump = bond_config.bump
    )]
    pub bond_config: Account<'info, BondConfig>,

    /// Se crea al redimir. Su existencia evita el doble reembolso.
    #[account(
        init,
        payer = investor,
        space = REDEMPTION_RECORD_SPACE,
        seeds = [
            b"redemption",
            bond_config.key().as_ref(),
            investor.key().as_ref()
        ],
        bump
    )]
    pub redemption_record: Account<'info, RedemptionRecord>,

    #[account(
        mut,
        seeds = [b"bond_mint"],
        bump = bond_config.bond_mint_bump
    )]
    pub bond_mint: Account<'info, Mint>,

    /// BonoDeuda del inversor (se quemara al redimir)
    #[account(
        mut,
        token::mint = bond_mint,
        token::authority = investor
    )]
    pub investor_bond_account: Account<'info, TokenAccount>,

    /// EuroCoin del inversor (recibira el reembolso)
    #[account(
        mut,
        token::mint = bond_config.eurocoin_mint
    )]
    pub investor_eurocoin_account: Account<'info, TokenAccount>,

    /// Tesoreria que paga el reembolso
    #[account(
        mut,
        seeds = [b"treasury"],
        bump = bond_config.treasury_bump
    )]
    pub treasury: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

// ───────────────────────────────────────────────
//  ESTADOS (CUENTAS ON-CHAIN)
// ───────────────────────────────────────────────

#[account]
#[derive(Debug)]
pub struct BondConfig {
    /// Emisor / administrador del programa
    pub authority: Pubkey,
    /// Mint del token EuroCoin (stablecoin)
    pub eurocoin_mint: Pubkey,
    /// Mint del token BonoDeuda
    pub bond_mint: Pubkey,
    /// Cuenta de tesoreria que custodia EuroCoin
    pub treasury: Pubkey,
    /// Valor nominal en EuroCoin enteros (1 000)
    pub nominal_value: u64,
    /// Tasa de cupon en puntos basicos (400 = 4%)
    pub coupon_rate_bps: u16,
    /// Prima de reembolso en puntos basicos (700 = 7%)
    pub redemption_rate_bps: u16,
    /// Timestamp de emision
    pub emission_date: i64,
    /// Timestamp de vencimiento
    pub maturity_date: i64,
    /// Timestamps de los 4 pagos anuales de cupon
    pub coupon_dates: [i64; 4],
    /// Total de bonos emitidos
    pub total_bonds_issued: u64,
    /// Total de EuroCoin recaudados (unidades base)
    pub total_eurocoin_raised: u64,
    /// Si true, omite verificaciones de fechas (para tests en localnet)
    pub skip_time_checks: bool,
    // Bumps de PDAs
    pub bump: u8,
    pub eurocoin_mint_bump: u8,
    pub bond_mint_bump: u8,
    pub treasury_bump: u8,
}

/// Registro de cupon cobrado por un inversor.
/// Su existencia como PDA garantiza que no se pueda cobrar dos veces.
#[account]
pub struct CouponClaim {
    pub investor: Pubkey,
    pub bond_config: Pubkey,
    pub coupon_index: u8,
    pub amount_claimed: u64,
    pub bump: u8,
}

/// Registro de reembolso. Su existencia como PDA evita el doble reembolso.
#[account]
pub struct RedemptionRecord {
    pub investor: Pubkey,
    pub bond_config: Pubkey,
    pub bonds_redeemed: u64,
    pub amount_received: u64,
    pub bump: u8,
}

// ───────────────────────────────────────────────
//  ERRORES
// ───────────────────────────────────────────────

#[error_code]
pub enum BondError {
    #[msg("Cantidad invalida")]
    InvalidAmount,
    #[msg("Desbordamiento aritmetico")]
    MathOverflow,
    #[msg("No autorizado")]
    Unauthorized,
    #[msg("Indice de cupon invalido (0-3)")]
    InvalidCouponIndex,
    #[msg("El cupon todavia no ha vencido")]
    CouponNotYetDue,
    #[msg("El bono todavia no ha vencido")]
    BondNotMatured,
    #[msg("No tienes tokens BonoDeuda")]
    NoBondsOwned,
}
