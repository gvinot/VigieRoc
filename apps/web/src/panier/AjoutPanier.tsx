import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShoppingBasket } from 'lucide-react';
import { useState } from 'react';
import { newIdempotencyKey } from '../api/client';
import { addToBasket, basketQuery, removeFromBasket } from '../api/queries';

/**
 * Décision du 12/12 (« Panier ») : sur la fiche, « Ajouter au panier », ou « Retirer du panier »
 * s'il y est déjà. L'API dit qui peut (`add_to_basket`, H197) ; le panier vient de l'API.
 */
export function AjoutPanier({ code }: { code: string }) {
  const queryClient = useQueryClient();
  const basket = useQuery(basketQuery()).data;
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const inBasket = basket?.items.some((i) => i.code === code) ?? false;

  const toggle = async () => {
    setPending(true);
    setFailure(undefined);
    try {
      const next = inBasket
        ? await removeFromBasket(code)
        : (await addToBasket([code], newIdempotencyKey())).basket;
      queryClient.setQueryData(basketQuery().queryKey, next);
    } catch {
      setFailure("Le panier n'a pas pu être mis à jour. Réessayez dans un instant.");
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="ep-bouton ep-bouton--pleine corps-fort"
        disabled={pending || basket === undefined}
        onClick={() => void toggle()}
      >
        <ShoppingBasket className="ep-icone" />
        {inBasket ? 'Retirer du panier' : 'Ajouter au panier'}
      </button>
      {failure && (
        <div className="ep-message ep-message--stop" role="alert">
          <p className="corps sans-marge">{failure}</p>
        </div>
      )}
    </>
  );
}
