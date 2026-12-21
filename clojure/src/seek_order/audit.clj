(ns seek-order.audit)

(defn first-divergence
  "Compare unique IDs from one full sort with finite pages on the same snapshot.
   Return nil on success. Page and slot are 1-based. The first empty page ends
   the scan. If pages simply run out, report the next page as missing.
   The result describes the first symptom, not the cause of a faulty query."
  [expected pages]
  (let [order (vec expected)
        ids (set order)
        loaded (vec (take-while seq pages))
        rows (vec (mapcat (fn [p page]
                            (map-indexed (fn [i id] [(inc p) (inc i) id]) page))
                          (range) loaded))
        observed (into #{} (map peek) rows)]
    (when-not (= (count ids) (count order))
      (throw (ex-info "The reference must contain unique IDs" {})))
    (loop [n 0, seen #{}]
      (if-let [[page slot id] (get rows n)]
        (let [more? (< n (count order))
              wanted (get order n)]
          (if (and more? (= wanted id))
            (recur (inc n) (conj seen id))
            (cond-> {:page page :slot slot :actual id
                     :kind (cond
                             (contains? seen id) :duplicate
                             (not (contains? ids id)) :unexpected
                             (contains? observed wanted) :reordered
                             :else :missing)}
              more? (assoc :expected wanted))))
        (when (< n (count order))
          {:page (inc (count loaded)) :slot 1 :kind :missing
           :expected (order n)})))))
