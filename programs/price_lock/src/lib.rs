//! price_lock — Phase 2 ONLY.
//!
//! Phase 1 ships with zero custom contracts: the Next.js app and the keeper
//! drive pm-AMM directly. This program exists to move the ladder, the caps and
//! the position accounting on chain so a lock is not a row in our JSON file.
//!
//! BUILD THIS ONLY WHEN PHASE 1 IS LIVE AND USED. It is checked in as a
//! reviewed skeleton: the accounts, the instruction surface and the solvency
//! invariant are specified, and the CPI bodies are marked `todo!()` rather than
//! half-written, so nobody mistakes it for audited code.
//!
//! Invariant to test before any of this goes near a deployment:
//!   vault.usdc + Σ(value of held YES across open products)
//!       >= vault.outstanding_exposure
//! with a test that sells the maximum number of locks across BOTH directions
//! and asserts every claim can be paid at the cap.

use anchor_lang::prelude::*;

declare_id!("Lat3h11111111111111111111111111111111111111");

pub const MAX_RUNGS: usize = 8;

#[program]
pub mod price_lock {
    use super::*;

    /// Create `Config`, `Vault` and the LP mint.
    pub fn initialize(_ctx: Context<Initialize>, _params: InitParams) -> Result<()> {
        todo!("Phase 2")
    }

    /// Create a `LockProduct` with empty rungs.
    pub fn create_product(_ctx: Context<CreateProduct>, _args: CreateProductArgs) -> Result<()> {
        todo!("Phase 2")
    }

    /// Register a pm-AMM market created separately as rung `index`.
    pub fn attach_rung(
        _ctx: Context<AttachRung>,
        _index: u8,
        _market: Pubkey,
        _strike: u64,
    ) -> Result<()> {
        todo!("Phase 2")
    }

    /// CPI `deposit_liquidity` from the vault into rung `index`.
    pub fn seed_rung(_ctx: Context<SeedRung>, _index: u8, _amount: u64) -> Result<()> {
        todo!("Phase 2")
    }

    /// Record a signed fare observation. Attestor-only.
    pub fn submit_attestation(
        _ctx: Context<SubmitAttestation>,
        _asset_id: [u8; 32],
        _price: u64,
        _publish_time: i64,
        _payload_hash: [u8; 32],
    ) -> Result<()> {
        todo!("Phase 2")
    }

    /// Check caps, CPI `swap` once per rung, create the `LockPosition`.
    pub fn buy_lock(
        _ctx: Context<BuyLock>,
        _notional: u64,
        _max_premium: u64,
        _nonce: u64,
    ) -> Result<()> {
        todo!("Phase 2")
    }

    /// After resolution: CPI `claim_winnings`, pay the owner, mark claimed.
    pub fn claim_lock(_ctx: Context<ClaimLock>) -> Result<()> {
        todo!("Phase 2")
    }

    /// Before expiry: CPI `swap` yesToUsdc and close the position.
    pub fn unlock(_ctx: Context<Unlock>) -> Result<()> {
        todo!("Phase 2")
    }

    pub fn deposit_lp(_ctx: Context<DepositLp>, _amount: u64) -> Result<()> {
        todo!("Phase 2")
    }

    /// Blocked if the withdrawal would breach exposure cover.
    pub fn withdraw_lp(_ctx: Context<WithdrawLp>, _shares: u64) -> Result<()> {
        todo!("Phase 2")
    }

    pub fn set_paused(_ctx: Context<SetPaused>, _paused: bool) -> Result<()> {
        todo!("Phase 2")
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct InitParams {
    pub keeper: Pubkey,
    pub attestor: Pubkey,
    pub treasury: Pubkey,
    pub load_bps: u16,
    pub max_notional_per_lock: u64,
    pub max_total_exposure: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CreateProductArgs {
    pub asset_id: [u8; 32],
    /// 0 = up (hurt by a rise), 1 = down (hurt by a fall).
    pub direction: u8,
    /// 0 = pyth, 1 = attested.
    pub source_kind: u8,
    pub price_source: Pubkey,
    pub expiry_ts: i64,
    pub spot_at_creation: u64,
    pub cap_bps: u16,
    pub rung_count: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
pub enum ProductStatus {
    Open,
    Expired,
    Resolved,
}

#[account]
pub struct Config {
    pub admin: Pubkey,
    pub keeper: Pubkey,
    pub attestor: Pubkey,
    pub treasury: Pubkey,
    pub load_bps: u16,
    pub max_notional_per_lock: u64,
    pub max_total_exposure: u64,
    pub paused: bool,
    pub bump: u8,
}

#[account]
pub struct LockProduct {
    pub asset_id: [u8; 32],
    pub direction: u8,
    pub source_kind: u8,
    pub price_source: Pubkey,
    pub expiry_ts: i64,
    /// 6-dp fixed point, like the collateral.
    pub spot_at_creation: u64,
    pub cap_bps: u16,
    pub rung_count: u8,
    pub rung_markets: [Pubkey; MAX_RUNGS],
    pub rung_strikes: [u64; MAX_RUNGS],
    pub status: ProductStatus,
    pub settlement_price: u64,
    pub total_notional_sold: u64,
    pub bump: u8,
}

#[account]
pub struct LockPosition {
    pub owner: Pubkey,
    pub product: Pubkey,
    pub nonce: u64,
    pub notional: u64,
    pub premium_paid: u64,
    pub rung_amounts: [u64; MAX_RUNGS],
    pub created_ts: i64,
    pub claimed: bool,
    pub bump: u8,
}

#[account]
pub struct Vault {
    pub usdc_account: Pubkey,
    pub lp_mint: Pubkey,
    pub total_deposits: u64,
    pub total_premiums: u64,
    pub total_claims: u64,
    pub outstanding_exposure: u64,
    pub bump: u8,
}

#[account]
pub struct Attestation {
    pub asset_id: [u8; 32],
    pub price: u64,
    pub publish_time: i64,
    pub payload_hash: [u8; 32],
    pub attestor: Pubkey,
    pub bump: u8,
}

/// The settlement comparison, on chain. One place, both directions, exactly as
/// `lib/pricing-core.cjs::settlementSide` does it off chain. A tie resolves NO.
pub fn settlement_is_yes(settlement_price: u64, strike: u64, direction: u8) -> bool {
    if direction == 0 {
        settlement_price > strike
    } else {
        settlement_price < strike
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CreateProduct<'info> {
    #[account(mut)]
    pub keeper: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AttachRung<'info> {
    pub keeper: Signer<'info>,
}

#[derive(Accounts)]
pub struct SeedRung<'info> {
    pub keeper: Signer<'info>,
}

#[derive(Accounts)]
pub struct SubmitAttestation<'info> {
    #[account(mut)]
    pub attestor: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct BuyLock<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ClaimLock<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
}

#[derive(Accounts)]
pub struct Unlock<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
}

#[derive(Accounts)]
pub struct DepositLp<'info> {
    #[account(mut)]
    pub depositor: Signer<'info>,
}

#[derive(Accounts)]
pub struct WithdrawLp<'info> {
    #[account(mut)]
    pub lp: Signer<'info>,
}

#[derive(Accounts)]
pub struct SetPaused<'info> {
    pub admin: Signer<'info>,
}

#[error_code]
pub enum LockError {
    Paused,
    ProductNotOpen,
    ProductNotResolved,
    ExpiryInPast,
    RungIndexOutOfBounds,
    RungAlreadyAttached,
    BadDirection,
    NotionalAboveCap,
    ExposureCapReached,
    PremiumAboveMax,
    AlreadyClaimed,
    NotOwner,
    StaleOracle,
    OracleConfidenceTooWide,
    BadAttestationSignature,
    MathOverflow,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settlement_side_matches_the_off_chain_engine() {
        // up: YES strictly above the strike.
        assert!(settlement_is_yes(101, 100, 0));
        assert!(!settlement_is_yes(100, 100, 0));
        assert!(!settlement_is_yes(99, 100, 0));
        // down: YES strictly below the strike.
        assert!(settlement_is_yes(99, 100, 1));
        assert!(!settlement_is_yes(100, 100, 1));
        assert!(!settlement_is_yes(101, 100, 1));
    }

    #[test]
    fn the_two_directions_never_agree_on_a_strict_move() {
        for s in [1u64, 50, 99, 101, 150, u64::MAX] {
            assert_ne!(settlement_is_yes(s, 100, 0), settlement_is_yes(s, 100, 1));
        }
    }
}
