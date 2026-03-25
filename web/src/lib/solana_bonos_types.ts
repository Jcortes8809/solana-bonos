/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/solana_bonos.json`.
 */
export type SolanaBonos = {
  "address": "9feSC4kjBJ877cRLiEPoLJo6huGuTAji9ktymnStgHDv",
  "metadata": {
    "name": "solanaBonos",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "buyBond",
      "docs": [
        "El inversor paga `bond_count * nominal` EuroCoin y recibe",
        "`bond_count` tokens BonoDeuda. El pago queda en la tesoreria."
      ],
      "discriminator": [
        213,
        80,
        222,
        237,
        246,
        145,
        5,
        94
      ],
      "accounts": [
        {
          "name": "buyer",
          "writable": true,
          "signer": true
        },
        {
          "name": "bondConfig",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  111,
                  110,
                  100,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "eurocoinMint",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  117,
                  114,
                  111,
                  99,
                  111,
                  105,
                  110,
                  95,
                  109,
                  105,
                  110,
                  116
                ]
              }
            ]
          }
        },
        {
          "name": "bondMint",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  111,
                  110,
                  100,
                  95,
                  109,
                  105,
                  110,
                  116
                ]
              }
            ]
          }
        },
        {
          "name": "buyerEurocoinAccount",
          "docs": [
            "EuroCoin del comprador (debe tener saldo suficiente)"
          ],
          "writable": true
        },
        {
          "name": "buyerBondAccount",
          "docs": [
            "Cuenta BonoDeuda del comprador (recibira los tokens)"
          ],
          "writable": true
        },
        {
          "name": "treasury",
          "docs": [
            "Tesoreria que recibe el pago en EuroCoin"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "bondCount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "claimCoupon",
      "docs": [
        "Cobra el cupon anual `coupon_index` (0-3) proporcional a los bonos",
        "que posee el inversor en el momento de la llamada.",
        "Si `skip_time_checks` es false, verifica que la fecha haya pasado."
      ],
      "discriminator": [
        210,
        153,
        241,
        46,
        195,
        18,
        161,
        99
      ],
      "accounts": [
        {
          "name": "investor",
          "writable": true,
          "signer": true
        },
        {
          "name": "bondConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  111,
                  110,
                  100,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "couponClaim",
          "docs": [
            "Se crea al cobrar el cupon. Si ya existe → Anchor lanza error (doble cobro imposible)."
          ],
          "writable": true
        },
        {
          "name": "investorBondAccount",
          "docs": [
            "Balance de BonoDeuda del inversor (solo lectura)"
          ]
        },
        {
          "name": "investorEurocoinAccount",
          "docs": [
            "Cuenta EuroCoin del inversor (recibira el cupon)"
          ],
          "writable": true
        },
        {
          "name": "treasury",
          "docs": [
            "Tesoreria que paga el cupon"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "couponIndex",
          "type": "u8"
        }
      ]
    },
    {
      "name": "initializeBond",
      "docs": [
        "Crea la configuración del bono, los mints de EuroCoin y BonoDeuda,",
        "y la cuenta de tesorería. Solo se llama una vez por el emisor."
      ],
      "discriminator": [
        135,
        182,
        183,
        104,
        169,
        38,
        102,
        147
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "bondConfig",
          "docs": [
            "PDA que almacena toda la configuracion del bono"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  111,
                  110,
                  100,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "eurocoinMint",
          "docs": [
            "Mint de EuroCoin — autoridad: bond_config PDA"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  117,
                  114,
                  111,
                  99,
                  111,
                  105,
                  110,
                  95,
                  109,
                  105,
                  110,
                  116
                ]
              }
            ]
          }
        },
        {
          "name": "bondMint",
          "docs": [
            "Mint de BonoDeuda — autoridad: bond_config PDA"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  111,
                  110,
                  100,
                  95,
                  109,
                  105,
                  110,
                  116
                ]
              }
            ]
          }
        },
        {
          "name": "treasury",
          "docs": [
            "Cuenta de tesoreria que acumula EuroCoin para pagar cupones y reembolsos"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "rent",
          "address": "SysvarRent111111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "skipTimeChecks",
          "type": "bool"
        }
      ]
    },
    {
      "name": "mintEurocoin",
      "docs": [
        "Acuna EuroCoin hacia cualquier cuenta token (solo el emisor puede llamar esto).",
        "Sirve para distribuir EuroCoin a inversores y financiar la tesoreria."
      ],
      "discriminator": [
        31,
        63,
        120,
        109,
        122,
        126,
        96,
        192
      ],
      "accounts": [
        {
          "name": "authority",
          "docs": [
            "Solo el emisor original puede llamar esta instruccion"
          ],
          "signer": true
        },
        {
          "name": "bondConfig",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  111,
                  110,
                  100,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "eurocoinMint",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  117,
                  114,
                  111,
                  99,
                  111,
                  105,
                  110,
                  95,
                  109,
                  105,
                  110,
                  116
                ]
              }
            ]
          }
        },
        {
          "name": "recipientTokenAccount",
          "docs": [
            "Cuenta token destino (ATA del receptor u otra cuenta valida con el mint correcto)"
          ],
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "redeemBond",
      "docs": [
        "Al vencimiento, quema los tokens BonoDeuda y devuelve al inversor:",
        "nominal + prima de reembolso (por cada bono).",
        "El cupon final (indice 3) debe cobrarse por separado con `claim_coupon(3)`."
      ],
      "discriminator": [
        237,
        148,
        187,
        58,
        24,
        181,
        75,
        170
      ],
      "accounts": [
        {
          "name": "investor",
          "writable": true,
          "signer": true
        },
        {
          "name": "bondConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  111,
                  110,
                  100,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "redemptionRecord",
          "docs": [
            "Se crea al redimir. Su existencia evita el doble reembolso."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  100,
                  101,
                  109,
                  112,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "bondConfig"
              },
              {
                "kind": "account",
                "path": "investor"
              }
            ]
          }
        },
        {
          "name": "bondMint",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  111,
                  110,
                  100,
                  95,
                  109,
                  105,
                  110,
                  116
                ]
              }
            ]
          }
        },
        {
          "name": "investorBondAccount",
          "docs": [
            "BonoDeuda del inversor (se quemara al redimir)"
          ],
          "writable": true
        },
        {
          "name": "investorEurocoinAccount",
          "docs": [
            "EuroCoin del inversor (recibira el reembolso)"
          ],
          "writable": true
        },
        {
          "name": "treasury",
          "docs": [
            "Tesoreria que paga el reembolso"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    }
  ],
  "accounts": [
    {
      "name": "bondConfig",
      "discriminator": [
        142,
        20,
        216,
        1,
        7,
        142,
        247,
        125
      ]
    },
    {
      "name": "couponClaim",
      "discriminator": [
        70,
        72,
        172,
        54,
        103,
        117,
        219,
        212
      ]
    },
    {
      "name": "redemptionRecord",
      "discriminator": [
        225,
        49,
        176,
        110,
        91,
        172,
        28,
        16
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "invalidAmount",
      "msg": "Cantidad invalida"
    },
    {
      "code": 6001,
      "name": "mathOverflow",
      "msg": "Desbordamiento aritmetico"
    },
    {
      "code": 6002,
      "name": "unauthorized",
      "msg": "No autorizado"
    },
    {
      "code": 6003,
      "name": "invalidCouponIndex",
      "msg": "Indice de cupon invalido (0-3)"
    },
    {
      "code": 6004,
      "name": "couponNotYetDue",
      "msg": "El cupon todavia no ha vencido"
    },
    {
      "code": 6005,
      "name": "bondNotMatured",
      "msg": "El bono todavia no ha vencido"
    },
    {
      "code": 6006,
      "name": "noBondsOwned",
      "msg": "No tienes tokens BonoDeuda"
    }
  ],
  "types": [
    {
      "name": "bondConfig",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "docs": [
              "Emisor / administrador del programa"
            ],
            "type": "pubkey"
          },
          {
            "name": "eurocoinMint",
            "docs": [
              "Mint del token EuroCoin (stablecoin)"
            ],
            "type": "pubkey"
          },
          {
            "name": "bondMint",
            "docs": [
              "Mint del token BonoDeuda"
            ],
            "type": "pubkey"
          },
          {
            "name": "treasury",
            "docs": [
              "Cuenta de tesoreria que custodia EuroCoin"
            ],
            "type": "pubkey"
          },
          {
            "name": "nominalValue",
            "docs": [
              "Valor nominal en EuroCoin enteros (1 000)"
            ],
            "type": "u64"
          },
          {
            "name": "couponRateBps",
            "docs": [
              "Tasa de cupon en puntos basicos (400 = 4%)"
            ],
            "type": "u16"
          },
          {
            "name": "redemptionRateBps",
            "docs": [
              "Prima de reembolso en puntos basicos (700 = 7%)"
            ],
            "type": "u16"
          },
          {
            "name": "emissionDate",
            "docs": [
              "Timestamp de emision"
            ],
            "type": "i64"
          },
          {
            "name": "maturityDate",
            "docs": [
              "Timestamp de vencimiento"
            ],
            "type": "i64"
          },
          {
            "name": "couponDates",
            "docs": [
              "Timestamps de los 4 pagos anuales de cupon"
            ],
            "type": {
              "array": [
                "i64",
                4
              ]
            }
          },
          {
            "name": "totalBondsIssued",
            "docs": [
              "Total de bonos emitidos"
            ],
            "type": "u64"
          },
          {
            "name": "totalEurocoinRaised",
            "docs": [
              "Total de EuroCoin recaudados (unidades base)"
            ],
            "type": "u64"
          },
          {
            "name": "skipTimeChecks",
            "docs": [
              "Si true, omite verificaciones de fechas (para tests en localnet)"
            ],
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "eurocoinMintBump",
            "type": "u8"
          },
          {
            "name": "bondMintBump",
            "type": "u8"
          },
          {
            "name": "treasuryBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "couponClaim",
      "docs": [
        "Registro de cupon cobrado por un inversor.",
        "Su existencia como PDA garantiza que no se pueda cobrar dos veces."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "investor",
            "type": "pubkey"
          },
          {
            "name": "bondConfig",
            "type": "pubkey"
          },
          {
            "name": "couponIndex",
            "type": "u8"
          },
          {
            "name": "amountClaimed",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "redemptionRecord",
      "docs": [
        "Registro de reembolso. Su existencia como PDA evita el doble reembolso."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "investor",
            "type": "pubkey"
          },
          {
            "name": "bondConfig",
            "type": "pubkey"
          },
          {
            "name": "bondsRedeemed",
            "type": "u64"
          },
          {
            "name": "amountReceived",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ]
};
