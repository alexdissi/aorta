package database

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

type Transactor interface {
	InTx(ctx context.Context, fn func(ctx context.Context) error) error
}

var ErrNoTx = errors.New("must run inside a transaction")

type txKey struct{}

func txFrom(ctx context.Context) (pgx.Tx, bool) {
	tx, ok := ctx.Value(txKey{}).(pgx.Tx)
	return tx, ok
}

func RequireTx(ctx context.Context) error {
	_, ok := txFrom(ctx)
	if !ok {
		return ErrNoTx
	}
	return nil
}

func (d *DB) InTx(ctx context.Context, fn func(ctx context.Context) error) error {
	_, nested := txFrom(ctx)
	if nested {
		return fn(ctx)
	}
	ctx, cancel := context.WithTimeout(ctx, WriteTimeout)
	defer cancel()
	tx, err := d.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin tx: %w", err)
	}
	defer func() {
		rollbackCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		_ = tx.Rollback(rollbackCtx)
	}()
	err = fn(context.WithValue(ctx, txKey{}, tx))
	if err != nil {
		return err
	}
	err = tx.Commit(ctx)
	if err != nil {
		return fmt.Errorf("commit tx: %w", err)
	}
	return nil
}
