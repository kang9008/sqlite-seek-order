(ns seek-order.audit-test
  (:require [clojure.test :refer [deftest is run-tests]]
            [seek-order.audit :refer [first-divergence]]))

(deftest matching-scans
  (is (nil? (first-divergence [] [])))
  (is (nil? (first-divergence [1 2 3] [[1] [2 3] []])))
  (is (nil? (first-divergence [false nil :k] [[false nil] [:k]]))))

(deftest missing-and-reordered
  (is (= {:page 2 :slot 1 :kind :missing :expected 2 :actual 3}
         (first-divergence [1 2 3] [[1] [3]])))
  (is (= {:page 1 :slot 2 :kind :reordered :expected 2 :actual 3}
         (first-divergence [1 2 3] [[1 3] [2]]))))

(deftest early-end
  (is (= {:page 2 :slot 1 :kind :missing :expected 2}
         (first-divergence [1 2] [[1] [] [2]])))
  (is (= {:page 2 :slot 1 :kind :missing :expected 2}
         (first-divergence [1 2] [[1]])))
  (is (= {:page 1 :slot 1 :kind :missing :expected nil}
         (first-divergence [nil] [[]]))))

(deftest duplicate-and-extra-rows
  (is (= {:page 2 :slot 1 :kind :duplicate :expected 3 :actual 2}
         (first-divergence [1 2 3] [[1 2] [2 3]])))
  (is (= {:page 1 :slot 2 :kind :duplicate :actual nil}
         (first-divergence [nil] [[nil nil]])))
  (is (= {:page 1 :slot 1 :kind :unexpected :actual :extra}
         (first-divergence [] [[:extra]])))
  (is (thrown? clojure.lang.ExceptionInfo
               (first-divergence [1 1] [[1 1]]))))

(defn -main [& _]
  (let [{:keys [fail error]} (run-tests 'seek-order.audit-test)]
    (when (pos? (+ fail error)) (System/exit 1))))
